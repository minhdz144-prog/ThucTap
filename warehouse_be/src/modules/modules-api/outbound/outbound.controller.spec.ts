import { PERMISSION } from '../../../common/constant/permission.constant';
import { PERMISSION_KEY } from '../../../common/decorators/permission.decorator';
import { OutboundController } from './outbound.controller';
import { OutboundService } from './outbound.service';

describe('OutboundController', () => {
  let controller: OutboundController;
  let service: jest.Mocked<Partial<OutboundService>>;

  beforeEach(() => {
    service = {
      createOutboundOrder: jest.fn().mockResolvedValue({ id: 1 }),
      allocateOutboundFEFO: jest.fn().mockResolvedValue({ items: [] }),
      reserveOutbound: jest.fn().mockResolvedValue({ status: 'RESERVED' }),
      handleShortage: jest.fn().mockResolvedValue({ action: 'SHORT_SHIP' }),
      createPickTask: jest.fn().mockResolvedValue({ pickTaskNo: 'PT-01' }),
      confirmPick: jest.fn().mockResolvedValue({ status: 'STAGED' }),
      recordCatchWeight: jest.fn().mockResolvedValue({ recorded: true }),
      shipOutbound: jest.fn().mockResolvedValue({ status: 'DELIVERED' }),
      receiveReturn: jest.fn().mockResolvedValue({ status: 'RECEIVED' }),
    };

    controller = new OutboundController(service as unknown as OutboundService);
  });

  describe('Permissions', () => {
    const permissionFor = (method: keyof OutboundController) =>
      Reflect.getMetadata(PERMISSION_KEY, OutboundController.prototype[method]);

    it.each([
      ['createOutboundOrder', PERMISSION.OUTBOUND.CREATE],
      ['allocateOutboundFEFO', PERMISSION.OUTBOUND.ALLOCATE],
      ['reserveOutbound', PERMISSION.OUTBOUND.RESERVE],
      ['handleShortage', PERMISSION.OUTBOUND.CREATE],
      ['createPickTask', PERMISSION.OUTBOUND.PICK],
      ['confirmPick', PERMISSION.OUTBOUND.PICK],
      ['recordCatchWeight', PERMISSION.OUTBOUND.PICK],
      ['shipOutbound', PERMISSION.OUTBOUND.SHIP],
      ['receiveReturn', PERMISSION.OUTBOUND.RETURN],
    ] as const)('binds %s to %s', (method, permission) => {
      expect(permissionFor(method)).toEqual(permission);
    });
  });

  describe('Endpoints delegation', () => {
    it('delegates createOutboundOrder and wraps response with 201', async () => {
      const res = await controller.createOutboundOrder({} as any);
      expect(service.createOutboundOrder).toHaveBeenCalled();
      expect(res.statusCode).toBe(201);
      expect(res.data).toEqual({ id: 1 });
    });

    it('delegates allocateOutboundFEFO and wraps response with 200', async () => {
      const res = await controller.allocateOutboundFEFO({} as any);
      expect(service.allocateOutboundFEFO).toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
    });

    it('delegates reserveOutbound and wraps response with 201', async () => {
      const res = await controller.reserveOutbound({} as any);
      expect(service.reserveOutbound).toHaveBeenCalled();
      expect(res.statusCode).toBe(201);
    });

    it('delegates confirmPick and wraps response with 201', async () => {
      const res = await controller.confirmPick({} as any);
      expect(service.confirmPick).toHaveBeenCalled();
      expect(res.statusCode).toBe(201);
    });

    it('delegates shipOutbound and wraps response with 201', async () => {
      const res = await controller.shipOutbound({} as any);
      expect(service.shipOutbound).toHaveBeenCalled();
      expect(res.statusCode).toBe(201);
    });

    it('delegates receiveReturn and wraps response with 201', async () => {
      const res = await controller.receiveReturn({} as any);
      expect(service.receiveReturn).toHaveBeenCalled();
      expect(res.statusCode).toBe(201);
    });
  });
});
