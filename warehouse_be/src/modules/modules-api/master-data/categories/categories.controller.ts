import { HttpStatus, SWAGGER_CONFIG } from '../../../../common/constant';
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiParam,
} from '@nestjs/swagger';
import { CategoriesService } from './categories.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateUomDto,
  UpdateUomDto,
} from '../dto/category-uom.dto';
import { responseSuccess } from '../../../../common/helpers/response.helper';
import { RequirePermission } from '../../../../common/decorators/permission.decorator';
import { PERMISSION } from '../../../../common/constant/permission.constant';

@ApiTags('Master Data - Categories & UoMs')
@ApiBearerAuth(SWAGGER_CONFIG.SECURITY_SCHEME)
@Controller('master-data')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @RequirePermission(PERMISSION.CATEGORY.READ)
  @Get('categories')
  @ApiOperation({ summary: 'Lấy danh sách danh mục nông sản (CATEGORY.READ)' })
  async findAllCategories() {
    const data = await this.categoriesService.findAllCategories();
    return responseSuccess(data, 'Lấy danh sách danh mục thành công');
  }

  @RequirePermission(PERMISSION.CATEGORY.READ)
  @Get('categories/:id')
  @ApiOperation({ summary: 'Xem chi tiết danh mục nông sản' })
  @ApiParam({ name: 'id', example: 1 })
  async findOneCategory(@Param('id', ParseIntPipe) id: number) {
    const data = await this.categoriesService.findOneCategory(id);
    return responseSuccess(data, 'Lấy chi tiết danh mục thành công');
  }

  @RequirePermission(PERMISSION.CATEGORY.CREATE)
  @Post('categories')
  @ApiOperation({ summary: 'Tạo danh mục nông sản mới (CATEGORY.CREATE)' })
  async createCategory(@Body() dto: CreateCategoryDto) {
    const data = await this.categoriesService.createCategory(dto);
    return responseSuccess(data, 'Tạo danh mục thành công', HttpStatus.CREATED);
  }

  @RequirePermission(PERMISSION.CATEGORY.UPDATE)
  @Put('categories/:id')
  @ApiOperation({ summary: 'Cập nhật thông tin danh mục (CATEGORY.UPDATE)' })
  @ApiParam({ name: 'id', example: 1 })
  async updateCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    const data = await this.categoriesService.updateCategory(id, dto);
    return responseSuccess(data, 'Cập nhật danh mục thành công');
  }

  @RequirePermission(PERMISSION.CATEGORY.DELETE)
  @Delete('categories/:id')
  @ApiOperation({ summary: 'Vô hiệu hoá danh mục (CATEGORY.DELETE)' })
  async deactivateCategory(@Param('id', ParseIntPipe) id: number) {
    const data = await this.categoriesService.deactivateCategory(id);
    return responseSuccess(data, 'Vô hiệu hoá danh mục thành công');
  }

  @RequirePermission(PERMISSION.UOM.READ)
  @Get('uoms')
  @ApiOperation({ summary: 'Lấy danh sách đơn vị tính (UOM.READ)' })
  async findAllUoms() {
    const data = await this.categoriesService.findAllUoms();
    return responseSuccess(data, 'Lấy danh sách đơn vị tính thành công');
  }

  @RequirePermission(PERMISSION.UOM.READ)
  @Get('uoms/:id')
  @ApiOperation({ summary: 'Xem chi tiết đơn vị tính (UOM.READ)' })
  async findOneUom(@Param('id', ParseIntPipe) id: number) {
    const data = await this.categoriesService.findOneUom(id);
    return responseSuccess(data, 'Lấy chi tiết đơn vị tính thành công');
  }

  @RequirePermission(PERMISSION.UOM.CREATE)
  @Post('uoms')
  @ApiOperation({ summary: 'Tạo đơn vị tính mới (UOM.CREATE)' })
  async createUom(@Body() dto: CreateUomDto) {
    const data = await this.categoriesService.createUom(dto);
    return responseSuccess(
      data,
      'Tạo đơn vị tính thành công',
      HttpStatus.CREATED,
    );
  }

  @RequirePermission(PERMISSION.UOM.UPDATE)
  @Put('uoms/:id')
  @ApiOperation({ summary: 'Cập nhật đơn vị tính (UOM.UPDATE)' })
  async updateUom(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUomDto,
  ) {
    const data = await this.categoriesService.updateUom(id, dto);
    return responseSuccess(data, 'Cập nhật đơn vị tính thành công');
  }

  @RequirePermission(PERMISSION.UOM.DELETE)
  @Delete('uoms/:id')
  @ApiOperation({ summary: 'Vô hiệu hoá đơn vị tính (UOM.DELETE)' })
  async deactivateUom(@Param('id', ParseIntPipe) id: number) {
    const data = await this.categoriesService.deactivateUom(id);
    return responseSuccess(data, 'Vô hiệu hoá đơn vị tính thành công');
  }
}
