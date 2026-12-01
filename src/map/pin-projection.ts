export interface AnchorScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export function getAnchorScreenPoint(ndcX: number, ndcY: number, ndcZ: number, width: number, height: number, result: AnchorScreenPoint = { x: 0, y: 0, visible: false }): AnchorScreenPoint {
  result.x = (ndcX * 0.5 + 0.5) * width;
  result.y = (0.5 - ndcY * 0.5) * height;
  result.visible = ndcX >= -1 && ndcX <= 1 && ndcY >= -1 && ndcY <= 1 && ndcZ >= -1 && ndcZ <= 1;
  return result;
}
