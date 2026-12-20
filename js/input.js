const KEY_MAP = {
  ArrowUp: 'up', w: 'up',
  ArrowDown: 'down', s: 'down',
  ArrowLeft: 'left', a: 'left',
  ArrowRight: 'right', d: 'right'
};

export class Input {
  constructor(onTune, onStart) {
    this.keys = new Set();
    this.onTune = onTune;
    this.onStart = onStart;
    this.handleDown = this.handleDown.bind(this);
    this.handleUp = this.handleUp.bind(this);
    window.addEventListener('keydown', this.handleDown);
    window.addEventListener('keyup', this.handleUp);
    window.addEventListener('blur', () => this.keys.clear());
  }

  handleDown(event) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (KEY_MAP[key] || key === ' ' || key === 'Enter' || key === 'q' || key === 'e') {
      event.preventDefault();
    }
    if (KEY_MAP[key]) this.keys.add(KEY_MAP[key]);
    if (!event.repeat && (key === 'q' || key === 'e')) this.onTune(key === 'q' ? -1 : 1);
    if (!event.repeat && (key === 'Enter' || key === ' ')) this.onStart();
  }

  handleUp(event) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (KEY_MAP[key]) this.keys.delete(KEY_MAP[key]);
  }

  destroy() {
    window.removeEventListener('keydown', this.handleDown);
    window.removeEventListener('keyup', this.handleUp);
  }
}
