import { createContext, useContext } from 'react';

export const VoiceRoomSpeakingContext = createContext(new Set());

export const useVoiceRoomSpeaking = () => useContext(VoiceRoomSpeakingContext);
