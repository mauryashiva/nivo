import type {
  AttributeDefinition,
  ProductAction,
  ProductDocument,
  ProductEdit,
  ProductFilter,
  ProductPage,
  ProductSetup,
} from '@nivo/types';
export abstract class ProductRepository {
  abstract setup(): Promise<ProductSetup>;
  abstract define(attribute: AttributeDefinition): Promise<void>;
  abstract list(filter: ProductFilter): Promise<ProductPage>;
  abstract get(id: string): Promise<ProductEdit>;
  abstract save(document: ProductDocument, publish: boolean): Promise<void>;
  abstract action(id: string, input: ProductAction): Promise<void>;
  abstract claimCleanup(): Promise<string[]>;
  abstract cleaned(asset: string): Promise<void>;
}
