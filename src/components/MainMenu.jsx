import { GAME_ENGINE } from '../hooks/useGame.js';
import { QUALITY_CHOICES } from '../game3d/quality.js';

const TIER_LABELS = { bas: 'basse', moyen: 'moyenne', haut: 'haute' };

function QualityPicker({ quality, onChange }) {
  return (
    <div className="quality-picker">
      <span id="quality-label" className="quality-label">
        Qualité graphique
        {quality.choice === 'auto' && quality.tier ? ` · ${TIER_LABELS[quality.tier]}` : ''}
      </span>
      <div className="quality-options" role="group" aria-labelledby="quality-label">
        {QUALITY_CHOICES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={quality.choice === id}
            className="quality-option"
            onClick={() => onChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function MainMenu({
  bestScore,
  onPlay,
  onInstructions,
  soundEnabled,
  onToggleSound,
  onInstall,
  quality,
  onQualityChange,
}) {
  return (
    <section className="screen-overlay menu-screen">
      <span className="eyebrow">LOMÉ · TOGO</span>
      <h1>
        LOMÉ
        <strong>RUNNER</strong>
      </h1>
      <p className="tagline">Cours. Esquive. Bats ton record.</p>
      <div className="menu-actions">
        <p className="pill">Meilleur score : {bestScore.toLocaleString('fr-FR')} m</p>
        <button className="primary-button" type="button" onClick={onPlay}>JOUER</button>
        <div className="button-row">
          <button className="light-button" type="button" onClick={onInstructions}>Instructions</button>
          <button className="light-button sound-button" type="button" aria-label={soundEnabled ? 'Son activé' : 'Son désactivé'} onClick={onToggleSound}>
            {soundEnabled ? 'Son' : 'Muet'}
          </button>
        </div>
        {GAME_ENGINE === '3d' && quality && <QualityPicker quality={quality} onChange={onQualityChange} />}
        {onInstall && (
          <button className="install-button" type="button" onClick={onInstall}>
            Installer l'appli sur l'écran d'accueil
          </button>
        )}
        <a className="engine-switch" href={GAME_ENGINE === '3d' ? '?moteur=2d' : '?'}>
          {GAME_ENGINE === '3d' ? 'Jouer à la version 2D classique' : 'Revenir à la version 3D'}
        </a>
      </div>
    </section>
  );
}
