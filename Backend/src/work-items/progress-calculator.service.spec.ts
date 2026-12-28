import { BadRequestException } from '@nestjs/common';
import { ProgressCalculatorService } from './progress-calculator.service';

describe('ProgressCalculatorService (Single Source of Truth)', () => {
  let service: ProgressCalculatorService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      workItem: {
        findMany: jest.fn(),
        update: jest.fn(),
      },
      dailyReportWorkItem: {
        groupBy: jest.fn(),
      },
      activity: {
        findMany: jest.fn(),
      },
    };
    service = new ProgressCalculatorService(prismaMock);
  });

  describe('calculateWorkItemWeights', () => {
    it('should calculate deterministic weights for multiple items and total value', () => {
      const result = service.calculateWorkItemWeights([
        { id: 'w1', targetVolume: 100, unitPrice: 10000 }, // 1,000,000 -> 25%
        { id: 'w2', targetVolume: 300, unitPrice: 10000 }, // 3,000,000 -> 75%
      ]);

      expect(result.totalValue).toBe(4000000);
      expect(result.totalWeightPercent).toBe(100);
      expect(result.items[0].itemValue).toBe(1000000);
      expect(result.items[0].weightPercent).toBe(25);
      expect(result.items[1].itemValue).toBe(3000000);
      expect(result.items[1].weightPercent).toBe(75);
    });

    it('should return zero weights without NaN when total value is zero', () => {
      const result = service.calculateWorkItemWeights([
        { id: 'w1', targetVolume: 0, unitPrice: 50000 },
        { id: 'w2', targetVolume: 10, unitPrice: 0 },
      ]);

      expect(result.totalValue).toBe(0);
      expect(result.totalWeightPercent).toBe(0);
      expect(result.items.every((i) => i.weightPercent === 0)).toBe(true);
    });

    it('should reject negative targetVolume or unitPrice', () => {
      expect(() =>
        service.calculateWorkItemWeights([{ id: 'w1', targetVolume: -5, unitPrice: 1000 }]),
      ).toThrow(BadRequestException);

      expect(() =>
        service.calculateWorkItemWeights([{ id: 'w1', targetVolume: 5, unitPrice: -1000 }]),
      ).toThrow(BadRequestException);
    });
  });

  describe('calculateActivityProgress', () => {
    it('should return 0 progress when there are no work items', () => {
      const result = service.calculateActivityProgress([]);
      expect(result.progressPercent).toBe(0);
      expect(result.totalWorkItems).toBe(0);
      expect(result.items).toEqual([]);
    });

    it('should return 0 progress when there are no realizations', () => {
      const result = service.calculateActivityProgress([
        { id: 'w1', targetVolume: 100, unitPrice: 1000, weightPercent: 40 },
        { id: 'w2', targetVolume: 150, unitPrice: 1000, weightPercent: 60 },
      ]);

      expect(result.progressPercent).toBe(0);
      expect(result.items[0].realizedVolume).toBe(0);
      expect(result.items[0].remainingVolume).toBe(100);
      expect(result.items[1].remainingVolume).toBe(150);
    });

    it('should accumulate partial progress accurately across multiple work items', () => {
      // w1: 50/100 * 40% = 20%
      // w2: 75/150 * 60% = 30%
      // total = 50%
      const result = service.calculateActivityProgress(
        [
          { id: 'w1', description: 'Galian', unit: 'm3', targetVolume: 100, unitPrice: 1000, weightPercent: 40 },
          { id: 'w2', description: 'Aspal', unit: 'ton', targetVolume: 150, unitPrice: 1000, weightPercent: 60 },
        ],
        { w1: 50, w2: 75 },
      );

      expect(result.progressPercent).toBe(50);
      expect(result.items[0].rawCompletionPercent).toBe(50);
      expect(result.items[0].progressContribution).toBe(20);
      expect(result.items[0].remainingVolume).toBe(50);
      expect(result.items[1].rawCompletionPercent).toBe(50);
      expect(result.items[1].progressContribution).toBe(30);
      expect(result.items[1].remainingVolume).toBe(75);
    });

    it('should handle targetVolume === 0 without division by zero', () => {
      const result = service.calculateActivityProgress(
        [
          { id: 'w1', targetVolume: 0, unitPrice: 1000, weightPercent: 0 },
          { id: 'w2', targetVolume: 100, unitPrice: 1000, weightPercent: 100 },
        ],
        { w1: 25, w2: 50 },
      );

      expect(Number.isNaN(result.progressPercent)).toBe(false);
      expect(result.progressPercent).toBe(50);
      expect(result.items[0].realizedVolume).toBe(25);
      expect(result.items[0].progressContribution).toBe(0);
      expect(result.items[0].isOverTarget).toBe(true);
      expect(result.items[0].overTargetVolume).toBe(25);
    });

    it('should preserve over-target realizedVolume while capping weighted contribution at item weight', () => {
      // w1 has weight 40%, target 100, realized 150 (150% raw, capped at 40% contribution)
      // w2 has weight 60%, target 100, realized 0 (0% contribution)
      // Total progress must be 40%, NOT 60% (over-realization on w1 cannot mask w2)
      const result = service.calculateActivityProgress(
        [
          { id: 'w1', targetVolume: 100, unitPrice: 1000, weightPercent: 40 },
          { id: 'w2', targetVolume: 100, unitPrice: 1500, weightPercent: 60 },
        ],
        { w1: 150, w2: 0 },
      );

      expect(result.progressPercent).toBe(40);
      expect(result.items[0].realizedVolume).toBe(150); // input tidak diubah diam-diam
      expect(result.items[0].rawCompletionPercent).toBe(150);
      expect(result.items[0].effectiveCompletionPercent).toBe(100);
      expect(result.items[0].progressContribution).toBe(40);
      expect(result.items[0].remainingVolume).toBe(0);
      expect(result.items[0].isOverTarget).toBe(true);
      expect(result.items[0].overTargetVolume).toBe(50);
    });
  });

  describe('calculateContractProgress', () => {
    it('should return 0 for empty activities and average for multiple activities', () => {
      expect(service.calculateContractProgress([])).toBe(0);
      expect(service.calculateContractProgress([20, 60, 100])).toBe(60);
      expect(service.calculateContractProgress([33.33, 66.67])).toBe(50);
    });
  });

  describe('DB aggregation without N+1 queries', () => {
    it('should batch query work items and daily report sums for multiple activities', async () => {
      prismaMock.workItem.findMany.mockResolvedValue([
        {
          id: 'w1',
          activityId: 'a1',
          divisionName: 'Divisi 1',
          paymentCode: '1.1',
          description: 'Item 1',
          unit: 'm3',
          targetVolume: 100,
          unitPrice: 1000,
          weightPercent: 100,
        },
        {
          id: 'w2',
          activityId: 'a2',
          divisionName: 'Divisi 2',
          paymentCode: '2.1',
          description: 'Item 2',
          unit: 'ton',
          targetVolume: 50,
          unitPrice: 2000,
          weightPercent: 100,
        },
      ]);
      prismaMock.dailyReportWorkItem.groupBy.mockResolvedValue([
        { workItemId: 'w1', _sum: { actualVolume: 25 } },
        { workItemId: 'w2', _sum: { actualVolume: 50 } },
      ]);

      const map = await service.calculateActivitiesProgressMap(['a1', 'a2']);

      expect(prismaMock.workItem.findMany).toHaveBeenCalledTimes(1);
      expect(prismaMock.dailyReportWorkItem.groupBy).toHaveBeenCalledTimes(1);
      expect(map.get('a1')?.progressPercent).toBe(25);
      expect(map.get('a2')?.progressPercent).toBe(100);
    });
  });
});
