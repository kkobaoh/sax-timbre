import { MicPermissionDenied, type Microphone, type OpenedMicrophone } from '../ports/Microphone.ts';

export type OpenMicrophoneResult =
  | { kind: 'opened'; mic: OpenedMicrophone }
  | { kind: 'denied' }
  | { kind: 'failed'; message: string };

/** マイクをオンにする（3.1 mic-off → listening／mic-denied） */
export async function openMicrophone(microphone: Microphone): Promise<OpenMicrophoneResult> {
  try {
    return { kind: 'opened', mic: await microphone.open() };
  } catch (e) {
    if (e instanceof MicPermissionDenied) return { kind: 'denied' };
    return { kind: 'failed', message: e instanceof Error ? e.message : String(e) };
  }
}
