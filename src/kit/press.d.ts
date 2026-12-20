import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent, PointerEvent as ReactPointerEvent } from 'react';
export declare function pulse(target: HTMLElement, marker?: 'irTap' | 'irMoving'): void;
export declare function fromPointer(target: Element): void;
declare function keyContact(event: ReactKeyboardEvent<HTMLElement>): void;
declare function pointerContact(event: ReactPointerEvent<HTMLElement>): void;
declare function clickContact(event: MouseEvent<HTMLElement>): void;
export declare const pressFeedback: {
    onPointerDownCapture: typeof pointerContact;
    onKeyDownCapture: typeof keyContact;
    onKeyUpCapture: typeof keyContact;
    onClickCapture: typeof clickContact;
};
export {};
