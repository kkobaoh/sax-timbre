import { MicPermissionDenied, MicUnavailable, type Microphone, type MicUnavailableReason, type OpenedMicrophone } from '../ports/Microphone.ts';

export type OpenMicrophoneResult =
  | { kind: 'opened'; mic: OpenedMicrophone }
  | { kind: 'denied' }
  | { kind: 'failed'; reason: MicUnavailableReason };

/** マイクをオンにする（3.1 mic-off → listening／mic-denied） */
export async function openMicrophone(microphone: Microphone): Promise<OpenMicrophoneResult> {
  try {
    return { kind: 'opened', mic: await microphone.open() };
  } catch (e) {
    if (e instanceof MicPermissionDenied) return { kind: 'denied' };
    return { kind: 'failed', reason: e instanceof MicUnavailable ? e.reason : 'unknown' };
  }
}
