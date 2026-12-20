import { type ReactNode } from 'react';
import { type ControlSize, type ValueProps } from './shared';
export interface MentionOption {
    id: string;
    label: string;
    /** Token inserted after the trigger character. Defaults to `label`. */
    value?: string;
    /** Trigger prefix character this option belongs to. Defaults to `'@'`. */
    trigger?: string;
    detail?: string;
    icon?: ReactNode;
    disabled?: boolean;
}
export interface MentionSelection {
    option: MentionOption;
    trigger: string;
    start: number;
    end: number;
}
export interface MentionInputProps extends ValueProps<string> {
    label: string;
    options: readonly MentionOption[];
    triggers?: readonly string[];
    onMentionSelect?: (selection: MentionSelection) => void;
    multiline?: boolean;
    rows?: number;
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
export declare function MentionInput({ label, options, triggers, onMentionSelect, multiline, rows, size, placeholder, hint, error, id: givenId, name, disabled, readOnly, className, ...props }: MentionInputProps): import("react").JSX.Element;
