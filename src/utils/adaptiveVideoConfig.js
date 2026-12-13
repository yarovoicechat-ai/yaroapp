export const getAdaptiveVideoConfig = (mode = 'normal') => {
  const reduced = mode === 'reduced';
  return {
    dimensions: reduced ? { width: 360, height: 640 } : { width: 540, height: 960 },
    frameRate: reduced ? 10 : 15,
    orientationMode: 0,
    degradationPreference: 2,
  };
};

export const shouldReduceVideoForQuality = quality => Number(quality) >= 3 && Number(quality) <= 6;
