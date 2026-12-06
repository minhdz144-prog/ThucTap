import { Module } from '@nestjs/common';
import { CategoriesController } from './categories/categories.controller';
import { CategoriesService } from './categories/categories.service';
import { LookupController } from './lookup/lookup.controller';
import { BarcodeLookupService } from './services/barcode-lookup.service';
import { SkuLabelService } from './services/sku-label.service';
import { UomConversionService } from './services/uom-conversion.service';
import { SkusController } from './skus/skus.controller';
import { SkusService } from './skus/skus.service';
import { SuppliersController } from './suppliers/suppliers.controller';
import { SuppliersService } from './suppliers/suppliers.service';
import { WarehousesController } from './warehouses/warehouses.controller';
import { WarehousesService } from './warehouses/warehouses.service';

@Module({
  controllers: [
    CategoriesController,
    SkusController,
    WarehousesController,
    SuppliersController,
    LookupController,
  ],
  providers: [
    SkuLabelService,
    CategoriesService,
    SkusService,
    WarehousesService,
    SuppliersService,
    UomConversionService,
    BarcodeLookupService,
  ],
  exports: [
    CategoriesService,
    SkusService,
    WarehousesService,
    SuppliersService,
    UomConversionService,
    BarcodeLookupService,
  ],
})
export class MasterDataModule {}
