export interface Point2D {
  x: number;
  y: number;
  visibility?: number;
}

export interface PoseMetrics2D {
  shoulderAlignmentDeg: number;
  hipAlignmentDeg: number;
  frontKneeAngleDeg: number;
  trunkLeanDeg: number;
}

export function angleBetweenThreePointsDeg(a: Point2D, b: Point2D, c: Point2D): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;

  const dot = abx * cbx + aby * cby;
  const magA = Math.hypot(abx, aby);
  const magC = Math.hypot(cbx, cby);
  if (magA === 0 || magC === 0) return 0;

  const cosTheta = Math.max(-1, Math.min(1, dot / (magA * magC)));
  return Number(((Math.acos(cosTheta) * 180) / Math.PI).toFixed(1));
}

export function lineTiltDeg(left: Point2D, right: Point2D): number {
  const dy = right.y - left.y;
  const dx = right.x - left.x;
  if (dx === 0 && dy === 0) return 0;
  return Number((Math.abs((Math.atan2(dy, dx) * 180) / Math.PI)).toFixed(1));
}

export function computePoseMetrics2D(landmarks: Point2D[]): PoseMetrics2D | null {
  if (landmarks.length < 29) return null;
  // MediaPipe Pose landmark indices:
  // 11: left_shoulder, 12: right_shoulder
  // 23: left_hip, 24: right_hip
  // 25: left_knee, 27: left_ankle
  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lHip = landmarks[23];
  const rHip = landmarks[24];
  const lKnee = landmarks[25];
  const lAnkle = landmarks[27];

  const shoulderAlignmentDeg = lineTiltDeg(lShoulder, rShoulder);
  const hipAlignmentDeg = lineTiltDeg(lHip, rHip);
  const frontKneeAngleDeg = angleBetweenThreePointsDeg(lHip, lKnee, lAnkle);

  const midShoulder: Point2D = {
    x: (lShoulder.x + rShoulder.x) / 2,
    y: (lShoulder.y + rShoulder.y) / 2,
  };
  const midHip: Point2D = {
    x: (lHip.x + rHip.x) / 2,
    y: (lHip.y + rHip.y) / 2,
  };
  const verticalAboveHip: Point2D = { x: midHip.x, y: midHip.y - 0.2 };
  const trunkLeanDeg = angleBetweenThreePointsDeg(midShoulder, midHip, verticalAboveHip);

  return {
    shoulderAlignmentDeg,
    hipAlignmentDeg,
    frontKneeAngleDeg,
    trunkLeanDeg,
  };
}
