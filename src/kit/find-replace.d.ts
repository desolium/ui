import { type ControlSize } from './shared';
export interface FindReplaceOptions {
    caseSensitive: boolean;
    wholeWord: boolean;
    regex: boolean;
}
export interface FindReplaceProps {
    label?: string;
    query?: string;
    defaultQuery?: string;
    onQueryChange?: (query: string) => void;
    replacement?: string;
    defaultReplacement?: string;
    onReplacementChange?: (replacement: string) => void;
    options?: FindReplaceOptions;
    defaultOptions?: Partial<FindReplaceOptions>;
    onOptionsChange?: (options: FindReplaceOptions) => void;
    matchCount?: number;
    currentMatch?: number;
    onNext?: () => void;
    onPrevious?: () => void;
    onReplace?: (replacement: string) => void;
    onReplaceAll?: (replacement: string) => void;
    onClose?: () => void;
    replaceOpen?: boolean;
    defaultReplaceOpen?: boolean;
    onReplaceOpenChange?: (open: boolean) => void;
    allowReplace?: boolean;
    queryPlaceholder?: string;
    replacePlaceholder?: string;
    error?: string;
    size?: ControlSize;
    disabled?: boolean;
    className?: string;
}
export declare function FindReplace({ label, query: controlledQuery, defaultQuery, onQueryChange, replacement: controlledReplacement, defaultReplacement, onReplacementChange, options: controlledOptions, defaultOptions, onOptionsChange, matchCount, currentMatch, onNext, onPrevious, onReplace, onReplaceAll, onClose, replaceOpen: controlledReplaceOpen, defaultReplaceOpen, onReplaceOpenChange, allowReplace, queryPlaceholder, replacePlaceholder, error, size, disabled, className, }: FindReplaceProps): import("react").JSX.Element;
