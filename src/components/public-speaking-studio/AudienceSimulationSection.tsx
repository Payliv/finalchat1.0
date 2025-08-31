import React, { useState, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  MessageSquare,
  Play,
  Users,
  Smile,
  Frown,
  Meh,
  Lightbulb,
  Volume2,
  Download,
  Loader2,
  Mic
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { aiService, AIMessage } from '@/services/aiService';
import { TypingIndicator } from '@/components/TypingIndicator';
import { AudioRecordingControls } from '@/components/AudioRecordingControls'; // Import AudioRecordingControls
import { RecordingState, AudioRecorderService } from '@/services/audioRecorderService'; // Import RecordingState and AudioRecorderService
import { TTSSettings } from '@/services/textToSpeechService'; // Import TTSSettings

export interface AudienceMessage {
  id: string;
  role: 'user' | 'audience';
  content: string;
  timestamp: string;
  persona?: string;
  audioUrl?: string; // Added for audience voice
}

const AUDIENCE_PERSONAS = [
  { value: 'curious', label: 'Curieux', icon: Lightbulb, description: 'Pose des questions ouvertes, cherche à comprendre.' },
  { value: 'skeptical', label: 'Sceptique', icon: Frown, description: 'Remet en question les arguments, cherche les failles.' },
  { value: 'professional', label: 'Professionnel', icon: Users, description: 'Attend des faits, des données, un langage formel.' },
  { value: 'friendly', label: 'Amical', icon: Smile, description: 'Encourage, mais peut poser des questions inattendues.' },
  { value: 'neutral', label: 'Neutre', icon: Meh, description: 'Écoute attentivement sans préjugés.' },
];

interface AudienceSimulationSectionProps {
  audienceMessages: AudienceMessage[];
  setAudienceMessages: React.Dispatch<React.SetStateAction<AudienceMessage[]>>;
  audienceInput: string;
  setAudienceInput: (input: string) => void;
  isAudienceResponding: boolean;
  setIsAudienceResponding: (isResponding: boolean) => void;
  selectedPersona: string;
  setSelectedPersona: (persona: string) => void;
  audioRecorder: AudioRecorderService; // Added to props
  recordingState: RecordingState; // Added to props
  handleStartRecording: () => Promise<void>; // Added to props
  handleStopRecording: () => Promise<any | null>; // Added to props
  handlePauseRecording: () => void; // Added to props
  handleResumeRecording: () => void; // Added to props
  ttsSettings: TTSSettings; // Added to props
  playTextToSpeech: (text: string, lang?: string) => Promise<void>; // Added to props
  isTtsPlaying: boolean; // Added to props
}

export const AudienceSimulationSection: React.FC<AudienceSimulationSectionProps> = ({
  audienceMessages,
  setAudienceMessages,
  audienceInput,
  setAudienceInput,
  isAudienceResponding,
  setIsAudienceResponding,
  selectedPersona,
  setSelectedPersona,
  audioRecorder,
  recordingState,
  handleStartRecording,
  handleStopRecording,
  handlePauseRecording,
  handleResumeRecording,
  ttsSettings,
  playTextToSpeech,
  isTtsPlaying,
}) => {
  const { toast } = useToast();
  const audienceChatScrollRef = useRef<HTMLDivElement>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [userAudioUrls, setUserAudioUrls] = useState<Record<string, string>>({});

  const startAudienceSimulation = useCallback(() => {
    setAudienceMessages([]);
    setUserAudioUrls({});
    const persona = AUDIENCE_PERSONAS.find(p => p.value === selectedPersona);
    const initialMessage: AudienceMessage = {
      id: crypto.randomUUID(),
      role: 'audience',
      content: `Je suis votre audience "${persona?.label}". Présentez votre sujet, je vous poserai des questions.`,
      timestamp: new Date().toISOString(),
      persona: persona?.label
    };
    setAudienceMessages([initialMessage]);
    toast({ title: "Simulation démarrée", description: `Votre audience est prête : ${persona?.label}.` });
    playTextToSpeech(initialMessage.content, ttsSettings.language); // Play initial message
  }, [selectedPersona, setAudienceMessages, toast, playTextToSpeech, ttsSettings.language]);

  const onStopRecordingAndRespond = async () => {
    try {
      const recording = await handleStopRecording();
      if (!recording) return;

      setIsTranscribing(true);
      const transcribedText = await AudioRecorderService.transcribeRecording(recording);
      
      // Créer une URL pour l'audio de l'utilisateur
      const audioUrl = URL.createObjectURL(recording.blob);
      const messageId = crypto.randomUUID();
      setUserAudioUrls(prev => ({ ...prev, [messageId]: audioUrl }));
      
      setAudienceInput(transcribedText);
      setIsTranscribing(false);
      toast({ title: "Enregistrement terminé", description: "Audio transcrit." });

      // Automatically send the transcribed text
      await handleAudienceResponse(transcribedText, messageId, audioUrl);

    } catch (error) {
      toast({ title: "Erreur", description: error instanceof Error ? error.message : "Erreur lors de l'enregistrement", variant: "destructive" });
      setIsTranscribing(false);
    }
  };

  const handleAudienceResponse = async (textInput: string = audienceInput, messageId?: string, audioUrl?: string) => {
    if (!textInput.trim() || isAudienceResponding) return;

    const finalMessageId = messageId || crypto.randomUUID();
    const userMessage: AudienceMessage = {
      id: finalMessageId,
      role: 'user',
      content: textInput,
      timestamp: new Date().toISOString(),
      audioUrl: audioUrl
    };
    setAudienceMessages(prev => [...prev, userMessage]);
    setAudienceInput('');
    setIsAudienceResponding(true);

    try {
      const persona = AUDIENCE_PERSONAS.find(p => p.value === selectedPersona);
      const systemPrompt = `Tu es une audience pour un exercice de prise de parole en public. Ton rôle est de poser des questions et de réagir au discours de l'utilisateur en adoptant la persona "${persona?.label}".
      Persona: ${persona?.description}
      Réponds de manière concise et réaliste, comme une vraie personne du public.`;

      const conversationHistory: AIMessage[] = audienceMessages.map(msg => ({
        role: msg.role === 'audience' ? 'assistant' : 'user',
        content: msg.content
      }));

      const result = await aiService.generateIntelligent(textInput, 'gpt-4o-mini', 'default', [...conversationHistory, { role: 'system', content: systemPrompt }].map(m => m.content));
      
      const aiResponse: AudienceMessage = {
        id: crypto.randomUUID(),
        role: 'audience',
        content: result.text,
        timestamp: new Date().toISOString(),
        persona: persona?.label
      };
      setAudienceMessages(prev => [...prev, aiResponse]);
      playTextToSpeech(aiResponse.content, ttsSettings.language); // Play AI response

    } catch (error) {
      console.error('Audience simulation error:', error);
      toast({ title: "Erreur de simulation", description: error instanceof Error ? error.message : "Impossible de simuler l'audience.", variant: "destructive" });
    } finally {
      setIsAudienceResponding(false);
    }
  };

  const handlePlayUserAudio = (messageId: string) => {
    const audioUrl = userAudioUrls[messageId];
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play();
    }
  };
  return (
    <Card className="h-[600px] flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Simulation d'Audience
        </CardTitle>
        <CardDescription>
          Entraînez-vous à répondre aux questions d'une audience IA.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col p-4">
        <div className="mb-4 flex items-center gap-3">
          <Label htmlFor="persona-select" className="sr-only">Sélectionner une persona</Label>
          <Select value={selectedPersona} onValueChange={setSelectedPersona}>
            <SelectTrigger id="persona-select" className="w-[180px]">
              <SelectValue placeholder="Sélectionner une persona" />
            </SelectTrigger>
            <SelectContent>
              {AUDIENCE_PERSONAS.map(persona => (
                <SelectItem key={persona.value} value={persona.value}>
                  <div className="flex items-center gap-2">
                    <persona.icon className="w-4 h-4" />
                    {persona.label}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={startAudienceSimulation} disabled={isAudienceResponding || isTtsPlaying}>
            <Play className="w-4 h-4 mr-2" /> Démarrer la simulation
          </Button>
        </div>

        <ScrollArea className="flex-1 border rounded-md p-4 bg-muted/20 mb-4" ref={audienceChatScrollRef}>
          <div className="space-y-4">
            {audienceMessages.map(msg => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[70%] p-3 rounded-lg ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-card border'}`}>
                  {msg.role === 'audience' && msg.persona && (
                    <Badge variant="secondary" className="mb-1 text-xs">
                      <Users className="w-3 h-3 mr-1" /> {msg.persona}
                    </Badge>
                  )}
                  <p className="text-sm">{msg.content}</p>
                  
                  {/* Audio pour les messages utilisateur */}
                  {msg.role === 'user' && msg.audioUrl && (
                    <div className="mt-2 pt-2 border-t border-border/30">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handlePlayUserAudio(msg.id)}
                          className="h-6 px-2 text-xs"
                        >
                          <Play className="w-3 h-3 mr-1" />
                          Écouter
                        </Button>
                        <Badge variant="outline" className="text-xs">
                          <Mic className="w-3 h-3 mr-1" />
                          Vocal
                        </Badge>
                      </div>
                    </div>
                  )}
                  
                  <p className="text-xs text-muted-foreground mt-1">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                  </p>
                  
                  {/* Audio pour les réponses de l'audience */}
                  {msg.role === 'audience' && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => playTextToSpeech(msg.content, ttsSettings.language)} 
                      disabled={isTtsPlaying}
                      className="mt-2 h-6 px-2 text-xs"
                    >
                      <Volume2 className="w-3 h-3 mr-1" />
                      {isTtsPlaying ? 'Lecture...' : 'Écouter IA'}
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {isAudienceResponding && <TypingIndicator modelName="Audience IA" />}
          </div>
        </ScrollArea>

        <div className="space-y-3">
          <Separator />
          
          <Textarea
            value={audienceInput}
            onChange={(e) => setAudienceInput(e.target.value)}
            placeholder="Répondez à l'audience..."
            className="flex-1 min-h-[40px] max-h-[100px]"
            disabled={isAudienceResponding || audienceMessages.length === 0 || isTtsPlaying || recordingState.isRecording || isTranscribing}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAudienceResponse(audienceInput);
              }
            }}
          />
          
          <div className="space-y-2">
            <Label className="text-sm font-medium">Réponse vocale</Label>
            <div className="p-3 border rounded-lg">
              <AudioRecordingControls
                recordingState={recordingState}
                onStartRecording={handleStartRecording}
                onPauseRecording={handlePauseRecording}
                onResumeRecording={handleResumeRecording}
                onStopRecording={onStopRecordingAndRespond}
                isTranscribing={isTranscribing}
                compact={true}
              />
            </div>
          </div>
          
          <div className="flex gap-2">
            <Button 
              onClick={() => handleAudienceResponse(audienceInput)} 
              disabled={!audienceInput.trim() || isAudienceResponding || isTtsPlaying || recordingState.isRecording || isTranscribing}
              className="flex-1"
            >
              {isAudienceResponding ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Audience répond...
                </>
              ) : (
                <>
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Envoyer
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};