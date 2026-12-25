import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  FeatureRequestArea,
  FeatureRequestStatus,
  Prisma,
} from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  createMockPrismaService,
  MockPrismaService,
} from '../common/testing/prisma-mock.helper';
import {
  createTestFeatureRequest,
  createTestFeatureVote,
} from '../common/testing/test-factory';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateFeatureRequestDto,
  RoadmapQueryDto,
  UpdateFeatureRequestDto,
} from './roadmap.dto';
import { RoadmapService, RoadmapUser } from './roadmap.service';

function createMockConfigService(
  env: Record<string, string | undefined> = {},
): ConfigService {
  return {
    get: jest.fn((key: string) => env[key]),
  } as unknown as ConfigService;
}

describe('RoadmapService', () => {
  let service: RoadmapService;
  let prisma: MockPrismaService;
  let configEnv: Record<string, string | undefined>;

  const regularUser: RoadmapUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.com',
    username: 'regular_user',
    tokenType: 'full',
  };

  const adminUser: RoadmapUser = {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'founder@prospera.app',
    username: 'founder',
    tokenType: 'full',
  };

  beforeEach(async () => {
    prisma = createMockPrismaService();
    configEnv = {
      ADMIN_EMAIL: 'founder@prospera.app',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoadmapService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: createMockConfigService(configEnv),
        },
      ],
    }).compile();

    service = module.get<RoadmapService>(RoadmapService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('returns guest view with isAdmin=false, hasVoted=false, isAuthor=false, safe authorName, and never selects or leaks email', async () => {
      const createdAt = new Date('2026-12-20T10:00:00.000Z');
      prisma.featureRequest.findMany.mockResolvedValue([
        {
          ...createTestFeatureRequest({
            id: 'item-1',
            title: 'Named Author Request',
            userId: 'author-1',
            createdAt,
            updatedAt: createdAt,
          }),
          author: { id: 'author-1', name: '  Ada Lovelace  ', username: 'ada' },
          _count: { votes: 5 },
        },
        {
          ...createTestFeatureRequest({
            id: 'item-2',
            title: 'Username Fallback Request',
            userId: 'author-2',
            createdAt,
            updatedAt: createdAt,
          }),
          author: { id: 'author-2', name: '   ', username: 'grace_h' },
          _count: { votes: 3 },
        },
        {
          ...createTestFeatureRequest({
            id: 'item-3',
            title: 'Seeded Prospera Item',
            userId: null,
            status: FeatureRequestStatus.PLANNED,
            createdAt,
            updatedAt: createdAt,
          }),
          author: null,
          _count: { votes: 1 },
        },
      ]);

      const result = await service.findAll(null, {});

      expect(result.isAdmin).toBe(false);
      expect(result.items).toHaveLength(3);
      expect(result.items.map((i) => i.authorName)).toEqual([
        'Ada Lovelace',
        'grace_h',
        'Prospera',
      ]);
      expect(result.items.every((i) => i.hasVoted === false)).toBe(true);
      expect(result.items.every((i) => i.isAuthor === false)).toBe(true);

      // Verify Prisma query selects only safe author fields (never email)
      const findManyCalls = prisma.featureRequest.findMany.mock.calls as Array<
        [{ include: { author: { select: Record<string, boolean> } } }]
      >;
      const findManyArg = findManyCalls[0][0];
      expect(findManyArg.include.author).toEqual({
        select: { id: true, name: true, username: true },
      });
      expect(findManyArg.include.author.select).not.toHaveProperty('email');
      expect(JSON.stringify(result)).not.toContain('email');
    });

    it('computes isAdmin, hasVoted, isAuthor for signed-in admin and sorts deterministically by votes DESC, createdAt DESC, id ASC', async () => {
      const sameTime = new Date('2026-12-01T00:00:00.000Z');
      const newerTime = new Date('2026-12-15T00:00:00.000Z');

      // Return intentionally unsorted rows from mock to verify deterministic ordering
      prisma.featureRequest.findMany.mockResolvedValue([
        {
          ...createTestFeatureRequest({
            id: 'item-b',
            title: 'Seeded B',
            userId: null,
            createdAt: sameTime,
            updatedAt: sameTime,
          }),
          author: null,
          _count: { votes: 4 },
          votes: [],
        },
        {
          ...createTestFeatureRequest({
            id: 'item-a',
            title: 'Seeded A',
            userId: adminUser.id,
            createdAt: sameTime,
            updatedAt: sameTime,
          }),
          author: { id: adminUser.id, name: 'Founder', username: 'founder' },
          _count: { votes: 4 },
          votes: [{ id: 'vote-1' }],
        },
        {
          ...createTestFeatureRequest({
            id: 'item-top',
            title: 'Most Voted',
            userId: regularUser.id,
            createdAt: sameTime,
            updatedAt: sameTime,
          }),
          author: { id: regularUser.id, name: null, username: 'regular_user' },
          _count: { votes: 12 },
          votes: [{ id: 'vote-2' }],
        },
        {
          ...createTestFeatureRequest({
            id: 'item-newer-tie',
            title: 'Newer With 4 Votes',
            userId: regularUser.id,
            createdAt: newerTime,
            updatedAt: newerTime,
          }),
          author: { id: regularUser.id, name: 'Reg', username: 'regular_user' },
          _count: { votes: 4 },
          votes: [],
        },
      ]);

      const result = await service.findAll(adminUser, {
        status: FeatureRequestStatus.PLANNED,
        area: FeatureRequestArea.ANALYTICS,
        sort: 'votes',
      });

      expect(result.isAdmin).toBe(true);
      expect(result.items.map((i) => i.id)).toEqual([
        'item-top',
        'item-newer-tie',
        'item-a',
        'item-b',
      ]);

      const itemA = result.items.find((i) => i.id === 'item-a');
      expect(itemA?.hasVoted).toBe(true);
      expect(itemA?.isAuthor).toBe(true);

      const itemTop = result.items.find((i) => i.id === 'item-top');
      expect(itemTop?.hasVoted).toBe(true);
      expect(itemTop?.isAuthor).toBe(false);

      expect(prisma.featureRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            status: FeatureRequestStatus.PLANNED,
            area: FeatureRequestArea.ANALYTICS,
          },
        }),
      );
    });

    it('sorts deterministically by createdAt DESC, id ASC when sort=newest', async () => {
      const older = new Date('2026-12-01T00:00:00.000Z');
      const newer = new Date('2026-12-20T00:00:00.000Z');

      prisma.featureRequest.findMany.mockResolvedValue([
        {
          ...createTestFeatureRequest({
            id: 'item-z',
            createdAt: older,
            updatedAt: older,
          }),
          author: null,
          _count: { votes: 99 },
        },
        {
          ...createTestFeatureRequest({
            id: 'item-b',
            createdAt: newer,
            updatedAt: newer,
          }),
          author: null,
          _count: { votes: 1 },
        },
        {
          ...createTestFeatureRequest({
            id: 'item-a',
            createdAt: newer,
            updatedAt: newer,
          }),
          author: null,
          _count: { votes: 0 },
        },
      ]);

      const result = await service.findAll(null, { sort: 'newest' });

      expect(result.items.map((i) => i.id)).toEqual([
        'item-a',
        'item-b',
        'item-z',
      ]);
    });

    it('treats partial 2FA user as unauthenticated guest', async () => {
      prisma.featureRequest.findMany.mockResolvedValue([
        {
          ...createTestFeatureRequest({
            id: 'item-1',
            userId: adminUser.id,
          }),
          author: { id: adminUser.id, name: 'Founder', username: 'founder' },
          _count: { votes: 2 },
        },
      ]);

      const result = await service.findAll(
        { ...adminUser, tokenType: 'partial' },
        {},
      );

      expect(result.isAdmin).toBe(false);
      expect(result.items[0].hasVoted).toBe(false);
      expect(result.items[0].isAuthor).toBe(false);
    });
  });

  describe('create', () => {
    it('creates feature request and author initial vote inside a transaction', async () => {
      const now = new Date('2026-12-23T12:00:00.000Z');
      prisma.featureRequest.create.mockResolvedValue({
        ...createTestFeatureRequest({
          id: 'req-new',
          title: 'Multi-currency wallets',
          description:
            'Support tracking accounts in EUR and USD simultaneously.',
          status: FeatureRequestStatus.REQUESTED,
          area: FeatureRequestArea.CORE,
          userId: regularUser.id,
          createdAt: now,
          updatedAt: now,
        }),
        author: {
          id: regularUser.id,
          name: 'Regular User',
          username: 'regular_user',
        },
      });
      prisma.featureVote.create.mockResolvedValue(
        createTestFeatureVote({
          featureRequestId: 'req-new',
          userId: regularUser.id,
        }),
      );

      const result = await service.create(regularUser, {
        title: '  Multi-currency wallets  ',
        description:
          '  Support tracking accounts in EUR and USD simultaneously.  ',
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.featureRequest.create).toHaveBeenCalledWith({
        data: {
          title: 'Multi-currency wallets',
          description:
            'Support tracking accounts in EUR and USD simultaneously.',
          area: FeatureRequestArea.CORE,
          status: FeatureRequestStatus.REQUESTED,
          userId: regularUser.id,
        },
        include: {
          author: { select: { id: true, name: true, username: true } },
        },
      });
      expect(prisma.featureVote.create).toHaveBeenCalledWith({
        data: {
          featureRequestId: 'req-new',
          userId: regularUser.id,
        },
      });
      expect(result).toEqual({
        id: 'req-new',
        title: 'Multi-currency wallets',
        description: 'Support tracking accounts in EUR and USD simultaneously.',
        status: FeatureRequestStatus.REQUESTED,
        area: FeatureRequestArea.CORE,
        voteCount: 1,
        hasVoted: true,
        isAuthor: true,
        authorName: 'Regular User',
        createdAt: now,
        updatedAt: now,
      });
    });

    it('rejects non-admin attempting to specify status other than REQUESTED with ForbiddenException', async () => {
      await expect(
        service.create(regularUser, {
          title: 'Sneaky Planned Item',
          description: 'Trying to inject a planned item without admin rights.',
          area: FeatureRequestArea.BUDGETS,
          status: FeatureRequestStatus.PLANNED,
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.featureRequest.create).not.toHaveBeenCalled();
    });

    it('allows admin to create directly in PLANNED, IN_PROGRESS, or SHIPPED', async () => {
      prisma.featureRequest.create.mockResolvedValue({
        ...createTestFeatureRequest({
          id: 'req-admin',
          title: 'Bank Sync Beta',
          description: 'Automated bank feed import for supported institutions.',
          status: FeatureRequestStatus.IN_PROGRESS,
          area: FeatureRequestArea.CORE,
          userId: adminUser.id,
        }),
        author: { id: adminUser.id, name: 'Founder', username: 'founder' },
      });
      prisma.featureVote.create.mockResolvedValue(createTestFeatureVote());

      const result = await service.create(adminUser, {
        title: 'Bank Sync Beta',
        description: 'Automated bank feed import for supported institutions.',
        area: FeatureRequestArea.CORE,
        status: FeatureRequestStatus.IN_PROGRESS,
      });

      const createCalls = prisma.featureRequest.create.mock.calls as Array<
        [{ data: { status: FeatureRequestStatus } }]
      >;
      expect(createCalls[0][0].data.status).toBe(
        FeatureRequestStatus.IN_PROGRESS,
      );
      expect(result.status).toBe(FeatureRequestStatus.IN_PROGRESS);
      expect(result.voteCount).toBe(1);
      expect(result.hasVoted).toBe(true);
    });

    it('allows non-admin to pass status REQUESTED explicitly', async () => {
      prisma.featureRequest.create.mockResolvedValue({
        ...createTestFeatureRequest({
          id: 'req-explicit',
          title: 'Custom Tags',
          description: 'Allow tagging transactions with custom user labels.',
          status: FeatureRequestStatus.REQUESTED,
          area: FeatureRequestArea.OTHER,
          userId: regularUser.id,
        }),
        author: {
          id: regularUser.id,
          name: 'Regular User',
          username: 'regular_user',
        },
      });
      prisma.featureVote.create.mockResolvedValue(createTestFeatureVote());

      const result = await service.create(regularUser, {
        title: 'Custom Tags',
        description: 'Allow tagging transactions with custom user labels.',
        area: FeatureRequestArea.OTHER,
        status: FeatureRequestStatus.REQUESTED,
      });

      expect(result.status).toBe(FeatureRequestStatus.REQUESTED);
      expect(result.area).toBe(FeatureRequestArea.OTHER);
    });
  });

  describe('toggleVote', () => {
    it('adds a vote when none exists and returns updated count', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          status: FeatureRequestStatus.REQUESTED,
        }),
      );
      prisma.featureVote.findUnique.mockResolvedValue(null);
      prisma.featureVote.create.mockResolvedValue(
        createTestFeatureVote({
          featureRequestId: 'req-1',
          userId: regularUser.id,
        }),
      );
      prisma.featureVote.count.mockResolvedValue(7);

      const result = await service.toggleVote(regularUser.id, 'req-1');

      expect(prisma.featureVote.create).toHaveBeenCalledWith({
        data: { featureRequestId: 'req-1', userId: regularUser.id },
      });
      expect(result).toEqual({
        id: 'req-1',
        voteCount: 7,
        hasVoted: true,
      });
    });

    it('removes a vote when already voted and returns updated count', async () => {
      const existingVote = createTestFeatureVote({
        id: 'vote-1',
        featureRequestId: 'req-1',
        userId: regularUser.id,
      });
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          status: FeatureRequestStatus.PLANNED,
        }),
      );
      prisma.featureVote.findUnique.mockResolvedValue(existingVote);
      prisma.featureVote.delete.mockResolvedValue(existingVote);
      prisma.featureVote.count.mockResolvedValue(5);

      const result = await service.toggleVote(regularUser.id, 'req-1');

      expect(prisma.featureVote.delete).toHaveBeenCalledWith({
        where: { id: 'vote-1' },
      });
      expect(result).toEqual({
        id: 'req-1',
        voteCount: 5,
        hasVoted: false,
      });
    });

    it('handles Prisma P2002 unique constraint race gracefully as voted', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          status: FeatureRequestStatus.IN_PROGRESS,
        }),
      );
      prisma.featureVote.findUnique.mockResolvedValue(null);
      prisma.featureVote.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '7.2.0',
        }),
      );
      prisma.featureVote.count.mockResolvedValue(9);

      const result = await service.toggleVote(regularUser.id, 'req-1');

      expect(result).toEqual({
        id: 'req-1',
        voteCount: 9,
        hasVoted: true,
      });
    });

    it('handles Prisma P2025 record-not-found race during unvote gracefully as unvoted', async () => {
      const existingVote = createTestFeatureVote({
        id: 'vote-1',
        featureRequestId: 'req-1',
        userId: regularUser.id,
      });
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          status: FeatureRequestStatus.PLANNED,
        }),
      );
      prisma.featureVote.findUnique.mockResolvedValue(existingVote);
      prisma.featureVote.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '7.2.0',
        }),
      );
      prisma.featureVote.count.mockResolvedValue(4);

      const result = await service.toggleVote(regularUser.id, 'req-1');

      expect(result).toEqual({
        id: 'req-1',
        voteCount: 4,
        hasVoted: false,
      });
    });

    it('rethrows unexpected errors during featureVote.delete', async () => {
      const existingVote = createTestFeatureVote({
        id: 'vote-1',
        featureRequestId: 'req-1',
        userId: regularUser.id,
      });
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          status: FeatureRequestStatus.PLANNED,
        }),
      );
      prisma.featureVote.findUnique.mockResolvedValue(existingVote);
      prisma.featureVote.delete.mockRejectedValue(
        new Error('Database connection lost'),
      );

      await expect(service.toggleVote(regularUser.id, 'req-1')).rejects.toThrow(
        'Database connection lost',
      );
      expect(prisma.featureVote.count).not.toHaveBeenCalled();
    });

    it('rethrows unexpected errors during featureVote.create', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          status: FeatureRequestStatus.REQUESTED,
        }),
      );
      prisma.featureVote.findUnique.mockResolvedValue(null);
      prisma.featureVote.create.mockRejectedValue(
        new Error('Database write failed'),
      );

      await expect(service.toggleVote(regularUser.id, 'req-1')).rejects.toThrow(
        'Database write failed',
      );
      expect(prisma.featureVote.count).not.toHaveBeenCalled();
    });

    it('rejects voting on SHIPPED items with BadRequestException', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-shipped',
          status: FeatureRequestStatus.SHIPPED,
        }),
      );

      await expect(
        service.toggleVote(regularUser.id, 'req-shipped'),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.featureVote.findUnique).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when item is missing or soft-deleted', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(null);

      await expect(
        service.toggleVote(regularUser.id, 'missing-id'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('updates active item fields and returns mapped response without exposing email', async () => {
      const now = new Date('2026-12-23T14:00:00.000Z');
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-1',
          userId: regularUser.id,
          status: FeatureRequestStatus.REQUESTED,
        }),
      );
      prisma.featureRequest.update.mockResolvedValue({
        ...createTestFeatureRequest({
          id: 'req-1',
          title: 'Updated Title',
          description: 'Updated detailed description for the roadmap card.',
          status: FeatureRequestStatus.PLANNED,
          area: FeatureRequestArea.ANALYTICS,
          userId: regularUser.id,
          createdAt: now,
          updatedAt: now,
        }),
        author: {
          id: regularUser.id,
          name: 'Regular User',
          username: 'regular_user',
        },
        _count: { votes: 8 },
        votes: [{ id: 'vote-admin' }],
      });

      const result = await service.update(adminUser.id, 'req-1', {
        title: '  Updated Title  ',
        description: '  Updated detailed description for the roadmap card.  ',
        status: FeatureRequestStatus.PLANNED,
        area: FeatureRequestArea.ANALYTICS,
      });

      expect(prisma.featureRequest.update).toHaveBeenCalledWith({
        where: { id: 'req-1' },
        data: {
          title: 'Updated Title',
          description: 'Updated detailed description for the roadmap card.',
          status: FeatureRequestStatus.PLANNED,
          area: FeatureRequestArea.ANALYTICS,
        },
        include: {
          author: { select: { id: true, name: true, username: true } },
          _count: { select: { votes: true } },
          votes: { where: { userId: adminUser.id }, select: { id: true } },
        },
      });
      expect(result).toEqual({
        id: 'req-1',
        title: 'Updated Title',
        description: 'Updated detailed description for the roadmap card.',
        status: FeatureRequestStatus.PLANNED,
        area: FeatureRequestArea.ANALYTICS,
        voteCount: 8,
        hasVoted: true,
        isAuthor: false,
        authorName: 'Regular User',
        createdAt: now,
        updatedAt: now,
      });
    });

    it('throws NotFoundException when updating missing or deleted item', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(null);

      await expect(
        service.update(adminUser.id, 'missing-id', {
          status: FeatureRequestStatus.SHIPPED,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('allows author to soft-delete their own REQUESTED item', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-own',
          userId: regularUser.id,
          status: FeatureRequestStatus.REQUESTED,
        }),
      );
      prisma.featureRequest.update.mockResolvedValue(
        createTestFeatureRequest({ id: 'req-own', deletedAt: new Date() }),
      );

      const res = await service.remove(regularUser, 'req-own');

      expect(res).toEqual({ deleted: true });
      const updateCalls = prisma.featureRequest.update.mock.calls as Array<
        [{ where: { id: string }; data: { deletedAt: Date } }]
      >;
      const updateCall = updateCalls[0][0];
      expect(updateCall.where).toEqual({ id: 'req-own' });
      expect(updateCall.data.deletedAt).toBeInstanceOf(Date);
    });

    it('blocks author from deleting their own PLANNED item with ForbiddenException', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-planned',
          userId: regularUser.id,
          status: FeatureRequestStatus.PLANNED,
        }),
      );

      await expect(service.remove(regularUser, 'req-planned')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.featureRequest.update).not.toHaveBeenCalled();
    });

    it('blocks non-author from deleting another user item with ForbiddenException', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-other',
          userId: '33333333-3333-4333-8333-333333333333',
          status: FeatureRequestStatus.REQUESTED,
        }),
      );

      await expect(service.remove(regularUser, 'req-other')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.featureRequest.update).not.toHaveBeenCalled();
    });

    it('allows admin to delete any item regardless of status or author', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(
        createTestFeatureRequest({
          id: 'req-shipped',
          userId: null,
          status: FeatureRequestStatus.SHIPPED,
        }),
      );
      prisma.featureRequest.update.mockResolvedValue(
        createTestFeatureRequest({ id: 'req-shipped', deletedAt: new Date() }),
      );

      const res = await service.remove(adminUser, 'req-shipped');

      expect(res).toEqual({ deleted: true });
      expect(prisma.featureRequest.update).toHaveBeenCalledTimes(1);
    });

    it('throws NotFoundException when item does not exist', async () => {
      prisma.featureRequest.findFirst.mockResolvedValue(null);

      await expect(service.remove(adminUser, 'missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('DTO validation', () => {
    it('validates CreateFeatureRequestDto trimming and length bounds', async () => {
      const valid = plainToInstance(CreateFeatureRequestDto, {
        title: '  Dark mode polish  ',
        description: '  Make charts even sharper on high contrast displays.  ',
        area: FeatureRequestArea.ANALYTICS,
      });
      expect(valid.title).toBe('Dark mode polish');
      expect(valid.description).toBe(
        'Make charts even sharper on high contrast displays.',
      );
      expect(await validate(valid)).toHaveLength(0);

      const tooShort = plainToInstance(CreateFeatureRequestDto, {
        title: '  ab  ',
        description: '  short  ',
      });
      const errors = await validate(tooShort);
      expect(errors.map((e) => e.property)).toEqual(
        expect.arrayContaining(['title', 'description']),
      );

      const tooLong = plainToInstance(CreateFeatureRequestDto, {
        title: 'a'.repeat(121),
        description: 'b'.repeat(1001),
        area: 'INVALID_AREA',
      });
      const longErrors = await validate(tooLong);
      expect(longErrors.map((e) => e.property)).toEqual(
        expect.arrayContaining(['title', 'description', 'area']),
      );
    });

    it('validates UpdateFeatureRequestDto and RoadmapQueryDto enums', async () => {
      const validEmpty = plainToInstance(UpdateFeatureRequestDto, {});
      expect(await validate(validEmpty)).toHaveLength(0);

      const validTitle = plainToInstance(UpdateFeatureRequestDto, {
        title: 'Valid title',
      });
      expect(await validate(validTitle)).toHaveLength(0);

      const validUpdate = plainToInstance(UpdateFeatureRequestDto, {
        status: FeatureRequestStatus.SHIPPED,
      });
      expect(await validate(validUpdate)).toHaveLength(0);

      const invalidQuery = plainToInstance(RoadmapQueryDto, {
        sort: 'popular',
      });
      const queryErrors = await validate(invalidQuery);
      expect(queryErrors.map((e) => e.property)).toContain('sort');
    });

    it('rejects explicit null values for non-nullable UpdateFeatureRequestDto fields', async () => {
      const nullCases: Array<[Record<string, unknown>, string]> = [
        [{ title: null }, 'title'],
        [{ description: null }, 'description'],
        [{ area: null }, 'area'],
        [{ status: null }, 'status'],
      ];

      for (const [payload, expectedProperty] of nullCases) {
        const dto = plainToInstance(UpdateFeatureRequestDto, payload);
        const errors = await validate(dto);
        expect(errors.map((e) => e.property)).toContain(expectedProperty);
      }
    });
  });
});
