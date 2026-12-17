import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AiCoreState } from '../types/health';

interface CentralAiCore3DProps {
  aiState: AiCoreState;
  statusLabel: string;
  compact?: boolean;
}

const _targetColor = new THREE.Color();
const _currentColor = new THREE.Color(0x10b981);

export function CentralAiCore3D({ aiState, statusLabel, compact = false }: CentralAiCore3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const aiStateRef = useRef<AiCoreState>(aiState);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    aiStateRef.current = aiState;
  }, [aiState]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let width = container.clientWidth || 360;
    let height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030706, 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 6.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Studio environment map for PBR reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // 3-point lighting rig
    const keyLight = new THREE.DirectionalLight(0xd1fae5, 2.2);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x34d399, 0x04110c, 0.9);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.8);
    rimLight.position.set(-4, -3, -4);
    scene.add(rimLight);

    const corePointLight = new THREE.PointLight(0x10b981, 3.2, 12, 1.5);
    scene.add(corePointLight);

    // Composite 3-12 part procedural AI core assembly
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Inner glowing energy core
    const coreGeo = new THREE.IcosahedronGeometry(0.92, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x059669,
      emissive: 0x10b981,
      emissiveIntensity: 1.15,
      metalness: 0.25,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rootGroup.add(coreMesh);

    // 2. Inner crystalline wireframe lattice
    const latticeGeo = new THREE.IcosahedronGeometry(1.18, 1);
    const latticeEdges = new THREE.EdgesGeometry(latticeGeo);
    const latticeMat = new THREE.LineBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.65,
    });
    const latticeMesh = new THREE.LineSegments(latticeEdges, latticeMat);
    rootGroup.add(latticeMesh);

    // 3. Machined dark titanium primary gyro ring
    const ring1Geo = new THREE.TorusGeometry(1.55, 0.045, 20, 96);
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x0d1f18,
      metalness: 0.92,
      roughness: 0.24,
      emissive: 0x064e3b,
      emissiveIntensity: 0.35,
    });
    const ring1 = new THREE.Mesh(ring1Geo, darkMetalMat);
    ring1.rotation.x = Math.PI * 0.32;
    rootGroup.add(ring1);

    // 4. Emerald holographic secondary ring
    const ring2Geo = new THREE.TorusGeometry(1.88, 0.025, 16, 110);
    const neonRingMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.35,
      metalness: 0.55,
      roughness: 0.2,
    });
    const ring2 = new THREE.Mesh(ring2Geo, neonRingMat);
    ring2.rotation.y = Math.PI * 0.28;
    rootGroup.add(ring2);

    // 5. Outer precision segmented arc ring
    const ring3Geo = new THREE.TorusGeometry(2.22, 0.032, 16, 96, Math.PI * 1.45);
    const brushedMat = new THREE.MeshStandardMaterial({
      color: 0x134e3a,
      metalness: 0.85,
      roughness: 0.3,
      emissive: 0x059669,
      emissiveIntensity: 0.45,
    });
    const ring3 = new THREE.Mesh(ring3Geo, brushedMat);
    ring3.rotation.z = Math.PI * 0.4;
    rootGroup.add(ring3);

    // 6. Opposite counter-arc
    const ring4Geo = new THREE.TorusGeometry(2.22, 0.02, 16, 64, Math.PI * 0.42);
    const ring4 = new THREE.Mesh(ring4Geo, neonRingMat);
    ring4.rotation.z = Math.PI * 1.5;
    rootGroup.add(ring4);

    // 7. Instanced sensor nodes mounted on ring1
    const nodeCount = 24;
    const nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 1.2,
      metalness: 0.6,
      roughness: 0.2,
    });
    const nodeInstances = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * 1.55, Math.sin(angle) * 1.55, 0);
      dummy.rotation.set(0, 0, angle);
      const scale = i % 3 === 0 ? 1.25 : 0.8;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      nodeInstances.setMatrixAt(i, dummy.matrix);
    }
    nodeInstances.instanceMatrix.needsUpdate = true;
    nodeInstances.computeBoundingSphere();
    ring1.add(nodeInstances);

    // 8. Orbital telemetry particle cloud
    const particleCount = 220;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const radius = 1.95 + Math.random() * 1.15;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pPositions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      pPositions[i * 3 + 2] = radius * Math.cos(phi);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x6ee7b7,
      size: 0.04,
      transparent: true,
      opacity: 0.78,
      sizeAttenuation: true,
    });
    const particleCloud = new THREE.Points(pGeo, pMat);
    rootGroup.add(particleCloud);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.45;
        pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.35;
      }
    };
    container.addEventListener('pointermove', handlePointerMove);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        width = Math.max(180, entry.contentRect.width);
        height = Math.max(180, entry.contentRect.height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
      }
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let speedMultiplier = 1;
    let pulseIntensity = 1.15;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const state = aiStateRef.current;

      let targetSpeed = 1.0;
      let targetGlow = 1.15;
      if (state === 'processing') {
        targetSpeed = 2.85;
        targetGlow = 2.1;
        _targetColor.setHex(0x34d399);
      } else if (state === 'syncing') {
        targetSpeed = 2.0;
        targetGlow = 1.75;
        _targetColor.setHex(0x2dd4bf);
      } else if (state === 'alert') {
        targetSpeed = 2.3;
        targetGlow = 2.0;
        _targetColor.setHex(0xf59e0b);
      } else {
        _targetColor.setHex(0x10b981);
      }

      speedMultiplier = THREE.MathUtils.damp(speedMultiplier, targetSpeed, 4, delta);
      pulseIntensity = THREE.MathUtils.damp(pulseIntensity, targetGlow, 4, delta);
      _currentColor.lerp(_targetColor, 1 - Math.exp(-5 * delta));

      coreMat.emissive.copy(_currentColor);
      neonRingMat.emissive.copy(_currentColor);
      corePointLight.color.copy(_currentColor);

      const breathing = prefersReducedMotion ? 1 : 1 + Math.sin(elapsed * 2.4 * speedMultiplier) * 0.045;
      coreMesh.scale.setScalar(breathing);
      coreMat.emissiveIntensity = pulseIntensity + (prefersReducedMotion ? 0 : Math.sin(elapsed * 3) * 0.25);

      if (!prefersReducedMotion) {
        coreMesh.rotation.y += delta * 0.42 * speedMultiplier;
        coreMesh.rotation.x += delta * 0.22 * speedMultiplier;

        latticeMesh.rotation.y -= delta * 0.35 * speedMultiplier;
        latticeMesh.rotation.z += delta * 0.18 * speedMultiplier;

        ring1.rotation.z += delta * 0.55 * speedMultiplier;
        ring1.rotation.y += delta * 0.16 * speedMultiplier;

        ring2.rotation.x -= delta * 0.65 * speedMultiplier;
        ring2.rotation.z += delta * 0.25 * speedMultiplier;

        ring3.rotation.y += delta * 0.32 * speedMultiplier;
        ring4.rotation.x += delta * 0.4 * speedMultiplier;

        particleCloud.rotation.y += delta * 0.12 * speedMultiplier;
        particleCloud.rotation.x = Math.sin(elapsed * 0.4) * 0.12;
      }

      rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, pointerX, 4, delta);
      rootGroup.rotation.x = THREE.MathUtils.damp(rootGroup.rotation.x, pointerY, 4, delta);

      renderer.render(scene, camera);
      if (!prefersReducedMotion) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      coreGeo.dispose();
      coreMat.dispose();
      latticeGeo.dispose();
      latticeEdges.dispose();
      latticeMat.dispose();
      ring1Geo.dispose();
      darkMetalMat.dispose();
      ring2Geo.dispose();
      neonRingMat.dispose();
      ring3Geo.dispose();
      brushedMat.dispose();
      ring4Geo.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      envTexture.dispose();
      renderer.dispose();
    };
  }, []);

  const stateTextMap: Record<AiCoreState, string> = {
    idle: 'Standby · Monitoring records',
    processing: 'Synthesizing clinical context',
    syncing: 'Ingesting wearable telemetry',
    alert: 'Attention flag detected',
  };

  return (
    <div className={`relative flex flex-col items-center justify-center ${compact ? 'h-56' : 'h-72 sm:h-80 lg:h-96'}`}>
      {contextLost ? (
        <div className="flex flex-col items-center justify-center h-full w-full rounded-2xl border border-emerald-500/20 bg-emerald-950/20 p-6 text-center">
          <div className="h-16 w-16 rounded-full border-2 border-emerald-400/50 bg-emerald-500/15 mb-3" />
          <p className="text-sm font-medium text-emerald-100">HealthCare AI Core Ready</p>
          <p className="text-xs text-emerald-300/70 mt-1">{statusLabel}</p>
        </div>
      ) : (
        <div
          ref={mountRef}
          aria-label="Interactive 3D HealthCare AI Core Visualization"
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />
      )}
      <div className="pointer-events-none mt-1 flex flex-col items-center text-center">
        <span className="text-xs font-medium tracking-wide text-emerald-300/90">
          {statusLabel || stateTextMap[aiState]}
        </span>
      </div>
    </div>
  );
}
