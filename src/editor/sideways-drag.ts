const COLUMNS_PER_SECOND = 32;

export class SidewaysDrag {
  private _direction: -1 | 0 | 1 = 0;
  private _columns = 0;

  get active(): boolean {
    return this._direction !== 0;
  }

  stop(): void {
    this._direction = 0;
    this._columns = 0;
  }

  aim(pointerX: number, width: number): void {
    const direction = pointerX <= 0 ? -1 : pointerX >= width - 1 ? 1 : 0;
    if (direction !== this._direction) this._columns = 0;
    this._direction = direction;
  }

  step(deltaTime: number): number {
    this._columns += (COLUMNS_PER_SECOND * deltaTime) / 1000;
    const whole = Math.floor(this._columns);
    this._columns -= whole;
    return this._direction * whole;
  }
}
