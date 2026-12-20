import { type ValueProps } from './shared';
export interface KeyValueEntry {
    id: string;
    key: string;
    value: string;
    secret?: boolean;
    enabled?: boolean;
}
export interface KeyValueEditorProps extends ValueProps<KeyValueEntry[]> {
    label: string;
    keyLabel?: string;
    valueLabel?: string;
    keyPlaceholder?: string;
    valuePlaceholder?: string;
    addLabel?: string;
    maskSecrets?: boolean;
    toggleable?: boolean;
    caseInsensitiveKeys?: boolean;
    maxRows?: number;
    hint?: string;
    error?: string;
    disabled?: boolean;
    readOnly?: boolean;
    className?: string;
}
export declare function KeyValueEditor({ label, keyLabel, valueLabel, keyPlaceholder, valuePlaceholder, addLabel, maskSecrets, toggleable, caseInsensitiveKeys, maxRows, hint, error, disabled, readOnly, className, ...props }: KeyValueEditorProps): import("react").JSX.Element;
