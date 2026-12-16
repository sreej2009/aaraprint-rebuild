import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, MeshBasicMaterial, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * The 3D previews' neutral studio light and soft contact shadow (scene-kit.tsx re-exports them).
 * Kept apart from the Studio's artwork code so the homepage hero can share the same light.
 */

/** A neutral studio: soft image-based light from a generated room (no files, no network). */
export function StudioLighting() {
  const gl = useThree((s) => s.gl);
  const environment = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return texture;
  }, [gl]);
  useEffect(() => () => environment.dispose(), [environment]);
  return (
    <>
      <primitive object={environment} attach="environment" />
      <directionalLight position={[0.3, 0.5, 0.4]} intensity={0.6} />
    </>
  );
}

/** A soft round shadow under the product: one small generated texture, no extra render pass. */
export function ContactShadow({ diameter }: { diameter: number }) {
  const { texture, material } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(0.42, 'rgba(0,0,0,0.38)');
      g.addColorStop(0.62, 'rgba(0,0,0,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    const shadow = new CanvasTexture(canvas);
    return { texture: shadow, material: new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, toneMapped: false }) };
  }, []);
  useEffect(
    () => () => {
      texture.dispose();
      material.dispose();
    },
    [texture, material],
  );
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0003, 0]} material={material} renderOrder={-1}>
      <planeGeometry args={[diameter, diameter]} />
    </mesh>
  );
}

