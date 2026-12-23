"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

type MarkerProps = {
  position: [number, number, number];
  kind: "tee" | "flag" | "carry";
  label?: string;
};

export function pinMarkerOpacity(metresPerPixel: number) {
  const projected = 2.39 / Math.max(0.001, metresPerPixel);
  return 1 - THREE.MathUtils.smoothstep(projected, 18, 30);
}

function markerArtwork(kind: MarkerProps["kind"], label: string) {
  const canvas = document.createElement("canvas");
  const width = kind === "carry" ? 116 : 40;
  const height = 40;
  canvas.width = width * 4;
  canvas.height = height * 4;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to draw course markers");
  ctx.scale(4, 4);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,20,8,.55)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  if (kind === "flag") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(17, 34, 6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(17, 34);
    ctx.lineTo(17, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(17, 4);
    ctx.lineTo(35, 9.5);
    ctx.lineTo(17, 16);
    ctx.closePath();
    ctx.fillStyle = "#ec4b30";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
  } else if (kind === "tee") {
    ctx.fillStyle = "#0a2b21";
    ctx.beginPath();
    ctx.arc(20, 20, 13, 0, 2 * Math.PI);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 20, 20);
  } else {
    ctx.beginPath();
    ctx.moveTo(12, 20);
    ctx.lineTo(32, 20);
    ctx.strokeStyle = "#e7ff79";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#0c2a21";
    ctx.beginPath();
    ctx.roundRect(31, 6, 79, 28, 14);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.stroke();
    ctx.fillStyle = "#f0ffab";
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 71, 20);
    ctx.beginPath();
    ctx.arc(12, 20, 7.5, 0, 2 * Math.PI);
    ctx.strokeStyle = "#103225";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#eaff6a";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, 20, 2, 0, 2 * Math.PI);
    ctx.fillStyle = "#fff";
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, width, height };
}

/** Keep signposts legible as the player zooms, anchored to the actual world coordinates. */
export function CourseMarker({ position, kind, label = "" }: MarkerProps) {
  const sprite = useRef<THREE.Sprite>(null);
  const { texture, width, height } = useMemo(() => markerArtwork(kind, label), [kind, label]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ camera, size }) => {
    if (!sprite.current) return;
    const scale = 2 / (size.height * camera.projectionMatrix.elements[5]);
    sprite.current.scale.set(width * scale, height * scale, 1);
    // The actual flagstick takes over as it becomes legible, including
    // when the player moves in close from the overhead or free camera.
    if (kind === "flag") {
      const distance = camera.position.distanceTo(sprite.current.position);
      const opacity = pinMarkerOpacity(distance * scale);
      sprite.current.visible = opacity > 0.01;
      sprite.current.material.opacity = opacity;
    }
  });
  return (
    <sprite
      ref={sprite}
      frustumCulled={false}
      renderOrder={kind === "carry" ? 41 : 40}
      position={position}
      center={kind === "flag" ? [17 / 40, 6 / 40] : kind === "carry" ? [12 / 116, 0.5] : [0.5, 0.5]}
    >
      <spriteMaterial
        map={texture}
        sizeAttenuation={false}
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        fog={false}
      />
    </sprite>
  );
}

export function HoleNumberMarker({
  position,
  number,
}: {
  position: MarkerProps["position"];
  number: number;
}) {
  return <CourseMarker kind="tee" position={position} label={String(number)} />;
}
