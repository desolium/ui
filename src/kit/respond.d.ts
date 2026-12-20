declare const answers: {
    refuse: () => {
        frames: {
            translate: string;
        }[];
        duration: number;
    };
    edgeX: (direction: number) => {
        frames: ({
            translate: string;
            offset?: undefined;
        } | {
            translate: string;
            offset: number;
        })[];
        duration: number;
    };
    edgeY: (direction: number) => {
        frames: ({
            offset?: undefined;
            translate: string;
        } | {
            translate: string;
            offset: number;
        })[];
        duration: number;
    };
    pop: () => {
        frames: ({
            offset?: undefined;
            scale: string;
        } | {
            scale: string;
            offset: number;
        })[];
        duration: number;
    };
    glow: () => {
        frames: ({
            offset?: undefined;
            boxShadow?: undefined;
        } | {
            boxShadow: string;
            offset: number;
        })[];
        duration: number;
    };
};
export type Answer = keyof typeof answers;
export declare function respond(target: Element | null | undefined, answer: Answer, direction?: 1 | -1): void;
export {};
