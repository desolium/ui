import { type ComponentPropsWithRef, type ReactNode } from 'react';
export interface ValueProps<T> {
    value?: T;
    defaultValue?: T;
    onValueChange?: (value: T) => void;
}
export declare function useValue<T>({ value, defaultValue, onValueChange }: ValueProps<T>, fallback: T): readonly [T, (next: T) => void];
/** `medium` is the 40 px form control. `small` is the 32 px control for toolbars and dense rows. */
export type ControlSize = 'small' | 'medium';
export type Tone = 'info' | 'positive' | 'caution' | 'critical';
/** A hex color that needs a checkerboard behind it to show what it lets through. */
export declare const seeThrough: (hex: string) => boolean;
/** A single color as a background image, so it can share an element with the checkerboard. */
export declare const flatColor: (color: string) => string;
export declare const clamp: (v: number, min?: number, max?: number) => number;
export declare function holdSelection(target: Element): () => void;
export declare function ActionKey({ children, className, ...props }: ComponentPropsWithRef<'button'>): import("react").JSX.Element;
export declare function Readout({ label, children }: {
    label: ReactNode;
    children: ReactNode;
}): import("react").JSX.Element;
