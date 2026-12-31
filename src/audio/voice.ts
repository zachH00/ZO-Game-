export interface VoiceLine {
  id: string;
  speaker: "vex" | "bram";
  text: string;
}

export interface VoicePlayback {
  last: VoiceLine | null;
  play(line: VoiceLine): void;
}

export function createVoiceHook(): VoicePlayback {
  return {
    last: null,
    play(line: VoiceLine) {
      this.last = line;
    },
  };
}
