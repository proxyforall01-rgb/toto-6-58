import clsx from "clsx";

type BallVariant = "normal" | "hot" | "warm" | "cold" | "gold" | "indigo";
type BallSize    = "sm" | "md" | "lg";

type Props = {
  n: number;
  variant?: BallVariant;
  size?: BallSize;
  glow?: boolean;
  title?: string;
};

export default function NumberBall({ n, variant = "normal", size = "md", glow = false, title }: Props) {
  return (
    <span
      title={title}
      className={clsx(
        "ball",
        `ball-${size}`,
        `ball-${variant}`,
        glow && `ball-${variant}-glow`
      )}
    >
      {String(n).padStart(2, "0")}
    </span>
  );
}

export function ballVariant(
  number: number,
  rank_hot: number,
  rank_cold: number
): BallVariant {
  if (rank_hot <= 8)            return "hot";
  if (rank_hot <= 18)           return "warm";
  if (rank_cold <= 8)           return "cold";
  return "normal";
}
