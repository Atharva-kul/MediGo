import * as Iriscan from '@iriscan/biometric-sdk-react-native';

export type FacePose = 'left' | 'center' | 'right';
type IriscanDirection = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'STRAIGHT';

const POSE_TO_IRISCAN: Record<FacePose, IriscanDirection> = {
  left: 'LEFT',
  center: 'STRAIGHT',
  right: 'RIGHT',
};

const IRISCAN_TO_POSE: Partial<Record<IriscanDirection, FacePose>> = {
  LEFT: 'left',
  STRAIGHT: 'center',
  RIGHT: 'right',
};

export interface FaceAnalysisResult {
  detectedPose: FacePose | null;
  rawDirection: IriscanDirection;
  livenessScore: number;
  livenessValid: boolean;
}

/**
 * Swappable FaceVerifier adapter wrapping @iriscan/biometric-sdk-react-native.
 *
 * Licensing note: The wrapper package is MIT-licensed, while the underlying
 * native Iriscan biometric SDK is GPL-3.0. Keeping all calls isolated inside
 * this adapter lets MediGo switch providers cleanly without touching screens.
 */
class IriscanFaceVerifier {
  private initialized = false;

  async init(): Promise<boolean> {
    if (this.initialized) return true;
    try {
      const ok = await Iriscan.configure({
        threshold: 0.72,
      });
      this.initialized = Boolean(ok);
      return this.initialized;
    } catch {
      return false;
    }
  }

  async analyzeFrame(imageBase64OrUri: string): Promise<FaceAnalysisResult> {
    await this.init();
    const [rawDirection, score, valid] = await Promise.all([
      Iriscan.livenessGetDirection(imageBase64OrUri),
      Iriscan.livenessScore(imageBase64OrUri),
      Iriscan.livenessValidate(imageBase64OrUri),
    ]);
    return {
      detectedPose: IRISCAN_TO_POSE[rawDirection] ?? null,
      rawDirection,
      livenessScore: Math.max(0, Math.min(1, Number(score) || 0)),
      livenessValid: Boolean(valid),
    };
  }

  matchesExpectedPose(result: FaceAnalysisResult, expected: FacePose): boolean {
    return result.rawDirection === POSE_TO_IRISCAN[expected];
  }

  async compareFaces(
    capturedImage: string,
    referenceImage: string,
  ): Promise<{ matched: boolean; score: number }> {
    await this.init();
    const [matched, score] = await Promise.all([
      Iriscan.faceCompare(capturedImage, referenceImage),
      Iriscan.faceScore(capturedImage, referenceImage),
    ]);
    return {
      matched: Boolean(matched),
      score: Math.max(0, Math.min(1, Number(score) || 0)),
    };
  }
}

export const faceVerifier = new IriscanFaceVerifier();
