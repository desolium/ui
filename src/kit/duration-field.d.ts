import { type ControlSize, type ValueProps } from './shared';
export type DurationFormat = 'hh:mm:ss' | 'mm:ss' | 'mm:ss:ff' | 'hh:mm:ss:ff';
export interface DurationFieldProps extends ValueProps<number> {
    label: string;
    format?: DurationFormat;
    fps?: number;
    min?: number;
    max?: number;
    size?: ControlSize;
    hint?: string;
    error?: string;
    id?: string;
    name?: string;
    disabled?: boolean;
    readOnly?: boolean;
    className?: string;
}
export declare function DurationField({ label, format, fps, min, max, size, hint, error, id: givenId, name, disabled, readOnly, className, ...props }: DurationFieldProps): import("react").JSX.Element;
