export function releaseVelocity(samples: readonly Sample[]): {
    vx: number;
    vy: number;
};
export function stepGlide(g: Body, dt: number, maxX: number, maxY: number): Body & {
    hitX: number;
    hitY: number;
    done: boolean;
};
export function squashKeyframes(hitX: number, hitY: number, w: number, h: number): Keyframe[] | null;
export function createShakeDetector(): {
    reset(): void;
    /** @param {Sample} s */
    push(s: Sample): boolean;
};
export function stepSpring(b: Body, tx: number, ty: number, dt: number): Body;
export function springSettled(b: Body, tx: number, ty: number): boolean;
export function jellyTransform(vx: number, vy: number): string;
export function stepCrazy(c: Crazy, dt: number, maxX: number, maxY: number, random?: () => number): Crazy & {
    vx: number;
    vy: number;
    hitX: number;
    hitY: number;
};
export function clampAnchor(a: Anchor, w: number, h: number, vw: number, vh: number): Anchor;
export function anchorFromRect(left: number, top: number, w: number, h: number, vw: number, vh: number): Anchor;
export function pickUnseen<T>(pool: readonly T[], seen: readonly T[], random?: () => number): {
    pick: T;
    seen: T[];
};
export function createMascot({ characters, container, storageKey, hidden: startHidden, labels, }: MascotOptions): {
    element: HTMLElement;
    character: Character;
    moveTo(x: number, y: number): void;
    setCollapsed(collapsed: boolean): Promise<void>;
    setHidden(hidden: boolean): void;
    crazy(duration?: number): void;
    calmDown(): void;
    destroy(): void;
};
export type Sample = {
    t: number;
    x: number;
    y: number;
};
export type Body = {
    x: number;
    y: number;
    vx: number;
    vy: number;
};
export type Crazy = {
    x: number;
    y: number;
    heading: number;
    turn: number;
};
export type Anchor = {
    h: "l" | "r";
    x: number;
    v: "t" | "b";
    y: number;
};
export type Character = {
    /**
     * Remembered (in sessionStorage) to avoid repeats.
     */
    id: string;
    /**
     * URL of the bot-avatar pack (.json).
     */
    pack: string;
    /**
     * The collapsed button's body color.
     */
    color: string;
    /**
     * SVG markup for the collapsed button, on its 50×42 viewBox: ears,
     * horns… `class="tone"` fills with `color`, `class="inner"` is a pale highlight, and
     * elements with `data-layer="back"` go behind the body (the rest in front of it).
     */
    mini?: string;
    /**
     * Scale of the whole collapsed button, body included. Default 1;
     * below 1 for a character whose `mini` reaches past the body, so that she takes up as much
     * room as the others.
     */
    miniScale?: number;
};
export type MascotOptions = {
    /**
     * One is picked per page load, no repeats until all have shown.
     */
    characters: Character[];
    /**
     * Default: document.body.
     */
    container?: HTMLElement;
    /**
     * Prefix for the localStorage / sessionStorage keys.
     */
    storageKey?: string;
    /**
     * Start hidden (see setHidden). The avatar is not created, nor its
     * pack loaded, until she is first shown expanded.
     */
    hidden?: boolean;
    /**
     * Tooltip and
     * accessible labels. Default: 'Poke me', 'Collapse', 'Expand'.
     */
    labels?: {
        poke?: string;
        collapse?: string;
        expand?: string;
    };
};
export type BotAvatarElement = HTMLElement & {
    track: string | null;
    idle: string | number[] | null;
    play(name: string): Promise<void>;
};
