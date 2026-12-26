declare module "cubejs" {
  export default class Cube {
    static fromString(s: string): Cube;
    static initSolver(): void;
    asString(): string;
    cp: number[];
    ep: number[];
    co: number[];
    eo: number[];
    solve(): string;
    move(s: string): Cube;
    isSolved(): boolean;
  }
}
