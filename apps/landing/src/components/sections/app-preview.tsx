import {
  Crop,
  Image as ImageIcon,
  Mic,
  MousePointer2,
  Settings,
  Video,
  Webcam,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import styles from './app-preview.module.css';
import { DeckScroll } from './deck-scroll';

interface Shot {
  file: string;
  title: string;
  text: string;
  alt: string;
  icon: LucideIcon;
}

const SHOTS: readonly Shot[] = [
  {
    file: 'record',
    icon: Video,
    title: 'Record',
    text: 'Drag a box, switch camera and mic, press Start.',
    alt: 'The Scrim Record page with a Start recording button, a folder button and switches for the camera and the microphone.',
  },
  {
    file: 'screenshot',
    icon: Crop,
    title: 'Screenshot',
    text: 'Capture a region, a window or the whole screen.',
    alt: 'The Scrim Screenshot page with a Take screenshot button and the shortcut keys.',
  },
  {
    file: 'cursor',
    icon: MousePointer2,
    title: 'Cursor',
    text: 'Pick a halo, ripples, both or none, and a color.',
    alt: 'The Scrim Cursor page showing four cursor styles and four halo colors.',
  },
  {
    file: 'zoom',
    icon: ZoomIn,
    title: 'Zoom',
    text: 'Choose how far it zooms and how long it holds.',
    alt: 'The Scrim Zoom page with the auto zoom switch, strength, hold and motion choices.',
  },
  {
    file: 'camera',
    icon: Webcam,
    title: 'Camera',
    text: 'Put your face in a small bubble in any corner.',
    alt: 'The Scrim Camera page with a Use camera switch and size, shape and position choices for the face bubble.',
  },
  {
    file: 'audio',
    icon: Mic,
    title: 'Audio',
    text: 'Keep or drop the sound and set the mic volume.',
    alt: 'The Scrim Audio page with a Keep sound switch and a Quieter, Normal and Louder choice for the microphone volume.',
  },
  {
    file: 'background',
    icon: ImageIcon,
    title: 'Background',
    text: 'Set the recording on a color with a soft shadow.',
    alt: 'The Scrim Background page with background choices, padding, corners and a shadow switch.',
  },
  {
    file: 'settings',
    icon: Settings,
    title: 'Settings',
    text: 'Change shortcuts, folders and start up choices.',
    alt: 'The Scrim Settings page with shortcuts, folders, recording choices and updates.',
  },
];

// The picker is plain radio buttons styled with CSS, so the deck works without JavaScript, by
// keyboard (arrow keys move between choices) and with a screen reader (a radio group). The chosen
// window comes to the front of the deck and its caption shows under it. The CSS counts children,
// so the radios, the windows and the tabs must stay in the same order.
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

      <DeckScroll className={styles.deck}>
        <legend className="visually-hidden">Choose a page of the app to look at</legend>

        {SHOTS.map((shot, index) => (
          <input
            key={shot.file}
            type="radio"
            name="app-page"
            id={`app-page-${shot.file}`}
            className={`visually-hidden ${styles.radio}`}
            defaultChecked={index === 0}
          />
        ))}

        <div className={styles.tabs}>
          {SHOTS.map((shot) => (
            <label key={shot.file} htmlFor={`app-page-${shot.file}`} className={styles.tab}>
              <shot.icon size={18} aria-hidden="true" />
              {shot.title}
            </label>
          ))}
        </div>

        <div className={styles.stage} data-stage>
          {SHOTS.map((shot) => (
            <figure key={shot.file} className={styles.shot}>
              <Image
                src={`/app/${shot.file}.webp`}
                alt={shot.alt}
                width={2560}
                height={1600}
                sizes="(min-width: 72rem) 68rem, 100vw"
                unoptimized
                className={styles.image}
              />
              <figcaption className={styles.caption}>
                <h3>{shot.title}</h3>
                <p>{shot.text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </DeckScroll>
    </section>
  );
}
