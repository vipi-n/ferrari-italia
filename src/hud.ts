import { LightingPreset } from './environment';

/**
 * STRICT ZERO-TEXT MINIMAL GLASS ICON DOCK + CONTINUOUS DAY/NIGHT SLIDER (Hidable via chevron icon or H key!)
 */
export class ZeroTextHUD {
  private readonly cutVeil = document.getElementById('cut-veil')!;
  private readonly cinemaVignette = document.getElementById('cinema-vignette')!;
  private readonly cinemaBarTop = document.getElementById('cinema-bar-top')!;
  private readonly cinemaBarBottom = document.getElementById('cinema-bar-bottom')!;
  private readonly iconDock = document.getElementById('icon-dock')!;
  private readonly revealZone = document.getElementById('hud-reveal-zone')!;
  private readonly dayNightSlider = document.getElementById('day-night-slider') as HTMLInputElement;
  private readonly btnCamera = document.getElementById('btn-camera')!;
  private readonly btnCinema = document.getElementById('btn-cinema')!;
  private readonly btnAudio = document.getElementById('btn-audio')!;
  private readonly btnHideDock = document.getElementById('btn-hide-dock')!;
  private readonly btnShowDock = document.getElementById('btn-show-dock')!;
  private readonly iconAudioOn = document.getElementById('icon-audio-on')!;
  private readonly iconAudioOff = document.getElementById('icon-audio-off')!;

  private hudHidden = false;
  private veilTimer = 0;

  constructor(callbacks: {
    onCycleCamera: () => void;
    onToggleCinema: () => void;
    onSetTimeOfDay: (t: number) => void;
    onToggleAudio: () => void;
  }) {
    // Prevent dock & restore-pill interactions from triggering canvas camera orbit
    this.iconDock.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.revealZone.addEventListener('pointerdown', (e) => e.stopPropagation());

    this.dayNightSlider.addEventListener('input', () => {
      const val = parseFloat(this.dayNightSlider.value) / 1000;
      callbacks.onSetTimeOfDay(val);
    });

    this.btnCamera.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCycleCamera();
    });
    this.btnCinema.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleCinema();
    });
    this.btnAudio.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleAudio();
    });
    this.btnHideDock.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setHudHidden(true);
    });
    this.btnShowDock.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setHudHidden(false);
    });
  }

  public setAutoCinemaActive(autoCinema: boolean): void {
    this.btnCinema.classList.toggle('active', autoCinema);
    this.btnCamera.classList.toggle('active', !autoCinema);
    this.cinemaVignette.classList.toggle('active', autoCinema);
    this.cinemaBarTop.classList.toggle('active', autoCinema);
    this.cinemaBarBottom.classList.toggle('active', autoCinema);
    this.iconDock.classList.toggle('cinema-offset', autoCinema);
    this.revealZone.classList.toggle('cinema-offset', autoCinema);
  }

  public setAudioMuted(muted: boolean): void {
    this.iconAudioOn.classList.toggle('hidden', muted);
    this.iconAudioOff.classList.toggle('hidden', !muted);
  }

  public setTimeOfDayVisual(t: number, _preset: LightingPreset): void {
    const targetVal = String(Math.round(t * 1000));
    if (this.dayNightSlider.value !== targetVal) {
      this.dayNightSlider.value = targetVal;
    }
  }

  public setHudHidden(hidden: boolean): void {
    this.hudHidden = hidden;
    this.iconDock.classList.toggle('hud-hidden', hidden);
    this.revealZone.classList.toggle('active', hidden);
  }

  public toggleHudVisibility(): void {
    this.setHudHidden(!this.hudHidden);
  }

  public flashCinemaCut(): void {
    this.cutVeil.classList.add('flash');
    this.veilTimer = 0.16;
  }

  public update(dt: number): void {
    if (this.veilTimer > 0) {
      this.veilTimer -= dt;
      if (this.veilTimer <= 0) {
        this.cutVeil.classList.remove('flash');
      }
    }
  }
}
