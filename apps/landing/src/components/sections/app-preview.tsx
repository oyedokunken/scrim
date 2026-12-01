import Image from 'next/image';
import styles from './app-preview.module.css';

interface Shot {
  file: string;
  title: string;
  text: string;
  alt: string;
}

const SHOTS: readonly Shot[] = [
  {
    file: 'record',
    title: 'Record',
    text: 'Drag a box, switch camera and mic, press Start.',
    alt: 'The Scrim Record page with a Start recording button, a folder button and switches for the camera and the microphone.',
  },
  {
    file: 'screenshot',
    title: 'Screenshot',
    text: 'Capture a region, a window or the whole screen.',
    alt: 'The Scrim Screenshot page with a Take screenshot button and the shortcut keys.',
  },
  {
    file: 'cursor',
    title: 'Cursor',
    text: 'Pick a halo, ripples, both or none, and a color.',
    alt: 'The Scrim Cursor page showing four cursor styles and four halo colors.',
  },
  {
    file: 'zoom',
    title: 'Zoom',
    text: 'Choose how far it zooms and how long it holds.',
    alt: 'The Scrim Zoom page with the auto zoom switch, strength, hold and motion choices.',
  },
  {
    file: 'camera',
    title: 'Camera',
    text: 'Put your face in a small bubble in any corner.',
    alt: 'The Scrim Camera page with a Use camera switch and size, shape and position choices for the face bubble.',
  },
  {
    file: 'audio',
    title: 'Audio',
    text: 'Keep or drop the sound and set the mic volume.',
    alt: 'The Scrim Audio page with a Keep sound switch and a Quieter, Normal and Louder choice for the microphone volume.',
  },
  {
    file: 'background',
    title: 'Background',
    text: 'Set the recording on a color with a soft shadow.',
    alt: 'The Scrim Background page with background choices, padding, corners and a shadow switch.',
  },
  {
    file: 'settings',
    title: 'Settings',
    text: 'Change shortcuts, folders and start up choices.',
    alt: 'The Scrim Settings page with shortcuts, folders, recording choices and updates.',
  },
];

function Screenshot({ shot }: { shot: Shot }) {
  return (
    <figure className={styles.figure}>
      <div className={styles.stage}>
        <Image
          src={`/app/${shot.file}.webp`}
          alt={shot.alt}
          width={2560}
          height={1600}
          sizes="(min-width: 60rem) 60rem, 100vw"
          unoptimized
          className={styles.image}
        />
      </div>
      <figcaption className={styles.caption}>
        <h3>{shot.title}</h3>
        <p>{shot.text}</p>
      </figcaption>
    </figure>
  );
}

export function AppPreview() {
  return (
    <section
      id="app-preview"
      aria-labelledby="app-preview-title"
      className={`section deferred container ${styles.preview}`}
    >
      <header className={styles.intro}>
        <h2 id="app-preview-title" className="section-title">
          See the app
        </h2>
        <p className="lead">
          Scrim is one small window. These are screenshots of the real app, with nothing to learn
          before your first recording.
        </p>
      </header>

      <div className={styles.grid}>
        {SHOTS.map((shot) => (
          <Screenshot key={shot.file} shot={shot} />
        ))}
      </div>
    </section>
  );
}
