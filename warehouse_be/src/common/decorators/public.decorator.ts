import { IS_PUBLIC_KEY } from '../constant';
import { SetMetadata } from '@nestjs/common';

export { IS_PUBLIC_KEY } from '../constant';
export const Public = () => {
  return SetMetadata(IS_PUBLIC_KEY, true);
};
