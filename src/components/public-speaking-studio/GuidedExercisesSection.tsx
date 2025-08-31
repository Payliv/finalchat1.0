import React, { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Lightbulb,
  Play,
  Loader2,
  CheckCircle,
  XCircle,
  Zap,
  RefreshCw,
  Volume2,
  Download,
  Copy,
  Mic
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { aiService, AIMessage } from '@/services/aiService';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import { AudioRecordingControls } from '@/components/AudioRecordingControls'; // Import AudioRecordingControls
import { RecordingState, AudioRecorderService } from '@/services/audioRecorderService'; // Import RecordingState and AudioRecorderService

interface GuidedExercisesSectionProps {
  dailyChallenge: string;
  setDailyChallenge: (challenge: string) => void;
  exerciseInput: string;
  setExerciseInput: (input: string) => void;
  isEvaluatingExercise: boolean;
  setIsEvaluatingExercise: (isEvaluating: boolean) => void;
  exerciseFeedback: string;
  setExerciseFeedback: (feedback: string) => void;
  audioRecorder: AudioRecorderService; // Added to props
  recordingState: RecordingState; // Added to props
  handleStartRecording: () => Promise<void>; // Added to props
  handleStopRecording: () => Promise<any | null>; // Added to props
  handlePauseRecording: () => void; // Added to props
  handleResumeRecording: () => void; // Added to props
}

export const GuidedExercisesSection: React.FC<GuidedExercisesSectionProps> = ({
  dailyChallenge,
  setDailyChallenge,
  exerciseInput,
  setExerciseInput,
  isEvaluatingExercise,
  setIsEvaluatingExercise,
  exerciseFeedback,
  setExerciseFeedback,
  audioRecorder,
  recordingState,
  handleStartRecording,
  handleStopRecording,
  handlePauseRecording,
  handleResumeRecording,
}) => {
  const { toast } = useToast();
  const [isTranscribing, setIsTranscribing] = useState(false); // Local state for transcription
  const [exerciseAudioUrl, setExerciseAudioUrl] = useState<string | null>(null);
  const [isPlayingExercise, setIsPlayingExercise] = useState(false);

  const generateDailyChallenge = async () => {
    setIsEvaluatingExercise(true);
    setDailyChallenge('');
    try {
      const prompt: AIMessage[] = [
        {
          role: 'system',
          content: `Tu es un coach en prise de parole en public. Génère un défi quotidien pour améliorer la spontanéité et la clarté.
          Le défi doit être une phrase simple comme "Explique-moi le concept de [concept] en 60 secondes." ou "Présente [sujet] comme si tu étais [personnage]."
          Réponds uniquement avec le défi.`
        },
        {
          role: 'user',
          content: 'Génère un nouveau défi quotidien.'
        }
      ];
      const result = await aiService.generateIntelligent('Génère un nouveau défi quotidien.', 'gpt-4o-mini', 'default', prompt.map(m => m.content));
      setDailyChallenge(result.text);
    } catch (error) {
      toast({ title: "Erreur", description: "Impossible de générer le défi quotidien.", variant: "destructive" });
    } finally {
      setIsEvaluatingExercise(false);
    }
  };

  const onStopRecordingAndEvaluate = async () => {
    try {
      const recording = await handleStopRecording();
      if (!recording) return;

      // Créer une URL pour la lecture audio
      const audioUrl = URL.createObjectURL(recording.blob);
      setExerciseAudioUrl(audioUrl);

      setIsTranscribing(true);
      const transcribedText = await AudioRecorderService.transcribeRecording(recording);
      setExerciseInput(transcribedText); // Set transcribed text to input for user to review/edit
      setIsTranscribing(false);
      toast({ title: "Enregistrement terminé", description: "Audio transcrit." });

      // Automatically evaluate the transcribed text
      await evaluateExercise(transcribedText);

    } catch (error) {
      toast({ title: "Erreur", description: error instanceof Error ? error.message : "Erreur lors de l'enregistrement", variant: "destructive" });
      setIsTranscribing(false);
    }
  };

  const evaluateExercise = async (textInput: string = exerciseInput) => {
    if (!textInput.trim()) {
      toast({ title: "Erreur", description: "Veuillez entrer votre réponse à l'exercice.", variant: "destructive" });
      return;
    }
    setIsEvaluatingExercise(true);
    setExerciseFeedback('');
    try {
      const prompt: AIMessage[] = [
        {
          role: 'system',
          content: `Tu es un coach en prise de parole en public. Évalue la performance de l'utilisateur pour le défi suivant: "${dailyChallenge}".
          Analyse la clarté, la concision, la pertinence et la spontanéité de sa réponse.
          Fournis un feedback constructif et des suggestions d'amélioration.
          Réponds en markdown.`
        },
        {
          role: 'user',
          content: `Voici ma réponse au défi:\n\n${textInput}`
        }
      ];
      const result = await aiService.generateIntelligent(textInput, 'gpt-4o-mini', 'default', prompt.map(m => m.content));
      setExerciseFeedback(result.text);
    } catch (error) {
      toast({ title: "Erreur", description: "Impossible d'évaluer l'exercice.", variant: "destructive" });
    } finally {
      setIsEvaluatingExercise(false);
    }
  };

  const handlePlayExerciseAudio = () => {
    if (exerciseAudioUrl) {
      setIsPlayingExercise(true);
      const audio = new Audio(exerciseAudioUrl);
      audio.play();
      audio.onended = () => setIsPlayingExercise(false);
      audio.onerror = () => setIsPlayingExercise(false);
    }
  };

  const handleDownloadExerciseAudio = () => {
    if (exerciseAudioUrl) {
      const a = document.createElement('a');
      a.href = exerciseAudioUrl;
      a.download = `exercice-${new Date().toISOString().split('T')[0]}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast({ title: "Téléchargement démarré", description: "Votre enregistrement d'exercice est en cours de téléchargement." });
    }
  };

  const handleCopyExerciseText = async () => {
    if (exerciseInput.trim()) {
      try {
        await navigator.clipboard.writeText(exerciseInput);
        toast({ title: "Copié", description: "Votre réponse a été copiée dans le presse-papiers." });
      } catch (error) {
        toast({ title: "Erreur", description: "Impossible de copier le texte.", variant: "destructive" });
      }
    }
  };
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            Exercice Quotidien
          </CardTitle>
          <CardDescription>
            Relevez un défi pour améliorer votre spontanéité.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button onClick={generateDailyChallenge} disabled={isEvaluatingExercise} className="w-full">
            <RefreshCw className="w-4 h-4 mr-2" /> Générer un défi
          </Button>
          {dailyChallenge && (
            <div className="p-4 border rounded-md bg-muted/20 space-y-3">
              <h3 className="font-semibold text-lg">Défi:</h3>
              <p className="text-primary font-medium text-xl">{dailyChallenge}</p>
              
              <Separator />
              
              <div>
                <Label htmlFor="exercise-input">Votre réponse</Label>
                <Textarea
                  id="exercise-input"
                  placeholder="Écrivez votre réponse au défi ici..."
                  value={exerciseInput}
                  onChange={(e) => setExerciseInput(e.target.value)}
                  className="min-h-[100px]"
                  disabled={isEvaluatingExercise || recordingState.isRecording || isTranscribing}
                />
                {exerciseInput.trim() && (
                  <div className="flex gap-2 mt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCopyExerciseText}
                      className="flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      Copier
                    </Button>
                    <Badge variant="secondary" className="text-xs">
                      {exerciseInput.split(' ').length} mots
                    </Badge>
                  </div>
                )}
              </div>
              
              <div className="space-y-2">
                <Label>Enregistrement vocal</Label>
                <div className="p-3 border rounded-lg">
                  <AudioRecordingControls
                    recordingState={recordingState}
                    onStartRecording={handleStartRecording}
                    onPauseRecording={handlePauseRecording}
                    onResumeRecording={handleResumeRecording}
                    onStopRecording={onStopRecordingAndEvaluate}
                    isTranscribing={isTranscribing}
                    compact={true}
                  />
                </div>
                
                {/* Lecture de l'enregistrement d'exercice */}
                {exerciseAudioUrl && (
                  <div className="p-3 border rounded-lg bg-muted/20 space-y-2">
                    <Label className="text-sm font-medium">Votre réponse vocale</Label>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handlePlayExerciseAudio}
                        disabled={isPlayingExercise}
                        className="flex items-center gap-1"
                      >
                        {isPlayingExercise ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        {isPlayingExercise ? 'Lecture...' : 'Écouter'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDownloadExerciseAudio}
                        className="flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        Télécharger
                      </Button>
                      <audio controls className="flex-1 h-8">
                        <source src={exerciseAudioUrl} type="audio/webm" />
                        Votre navigateur ne supporte pas l'élément audio.
                      </audio>
                    </div>
                  </div>
                )}
              </div>
              
              <Button onClick={() => evaluateExercise()} disabled={!exerciseInput.trim() || isEvaluatingExercise || recordingState.isRecording} className="w-full">
                {isEvaluatingExercise ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Évaluation...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" /> Évaluer ma réponse
                  </>
                )}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5" />
            Feedback de l'Exercice
          </CardTitle>
          <CardDescription>
            Recevez des conseils personnalisés pour votre performance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {exerciseFeedback ? (
            <ScrollArea className="h-[400px] p-4 border rounded-md bg-muted/20">
              <MarkdownRenderer content={exerciseFeedback} />
            </ScrollArea>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Lightbulb className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun feedback pour le moment.</p>
              <p className="text-sm mt-1">Terminez un exercice pour obtenir un feedback.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};