/** A telefonos karakterválasztó képeihez. Futtatja: art/portre.mjs */
import { AnimationMixer, DirectionalLight, HemisphereLight, PerspectiveCamera, PMREMGenerator, Scene, WebGLRenderer, NeutralToneMapping, Box3, Vector3 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

(window as any).portre = async (i: number): Promise<string> => {
  const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(480, 480); r.toneMapping = NeutralToneMapping; r.setClearColor(0, 0);
  const scene = new Scene(), cam = new PerspectiveCamera(20, 1, 0.1, 50);
  scene.environment = new PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  const sun = new DirectionalLight('#fff1dc', 2.6); sun.position.set(-7, 14, 12);
  scene.add(sun, new HemisphereLight('#d8f4ff', '#c8d8d0', 1));
  const g = await new GLTFLoader().loadAsync(`/models/alany-${i}.glb`);
  scene.add(g.scene);
  const mixer = new AnimationMixer(g.scene);
  mixer.clipAction(g.animations.find((a) => a.name === 'Idle')!).play();
  mixer.setTime(0.3);
  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(g.scene, true), c = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
  const tall = Math.max(size.x, size.y) * 1.06;
  cam.position.set(c.x, c.y + 0.7, c.z + tall / (2 * Math.tan(Math.PI / 18)) + size.z / 2);
  cam.lookAt(c);
  r.render(scene, cam);
  const out = r.domElement.toDataURL('image/webp', 0.9);
  r.dispose();
  return out;
};
