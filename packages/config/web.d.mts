export declare function webConfig(): {
  poweredByHeader: boolean;
  transpilePackages: string[];
  rewrites(): Promise<{ source: string; destination: string }[]>;
};
