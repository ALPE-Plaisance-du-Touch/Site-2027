import Image from 'next/image';
import logo from '@/assets/logo-alpe.png';
import styles from './page.module.css';

const LOGO_WIDTH = 280;

export default function HomePage() {
  return (
    <div className={styles.placeholder}>
      <Image
        src={logo}
        alt="ALPE — Association Locale de Parents d'Élèves, Plaisance du Touch"
        width={LOGO_WIDTH}
        priority
      />
      <h1>
        Le bien-être de l&apos;élève, <span className={styles.accent}>depuis 1987</span>
      </h1>
      <p className={styles.lead}>Le nouveau site de l&apos;association est en cours de construction.</p>
    </div>
  );
}
