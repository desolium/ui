import { type ControlSize, type ValueProps } from './shared';
export interface UnitValue {
    amount: number | null;
    unit: string;
}
export interface UnitOption {
    value: string;
    label?: string;
    min?: number;
    max?: number;
    step?: number;
}
export interface UnitFieldProps extends ValueProps<UnitValue> {
    label: string;
    units?: readonly (string | UnitOption)[];
    min?: number;
    max?: number;
    step?: number;
    allowAuto?: boolean;
    scrub?: boolean;
    size?: ControlSize;
    placeholder?: string;
    hint?: string;
    error?: string;
    id?: string;
    name?: string;
    disabled?: boolean;
    readOnly?: boolean;
    className?: string;
}
export declare function UnitField({ label, value, defaultValue, onValueChange, units, min, max, step, allowAuto, scrub, size, placeholder, hint, error, id: givenId, name, disabled, readOnly, className, }: UnitFieldProps): import("react").JSX.Element;
