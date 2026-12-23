import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  FeatureRequestArea,
  FeatureRequestStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isAdminUser } from './admin.guard';
import {
  CreateFeatureRequestDto,
  RoadmapItemResponse,
  RoadmapListResponse,
  RoadmapQueryDto,
  RoadmapVoteResponse,
  UpdateFeatureRequestDto,
} from './roadmap.dto';

export interface RoadmapUser {
  id: string;
  email: string;
  username?: string;
  tokenType?: 'full' | 'partial';
}

const AUTHOR_SELECT = {
  id: true,
  name: true,
  username: true,
} as const;

interface SafeAuthor {
  id: string;
  name: string | null;
  username: string;
}

interface RoadmapRecord {
  id: string;
  title: string;
  description: string;
  status: FeatureRequestStatus;
  area: FeatureRequestArea;
  userId: string | null;
  createdAt: Date;
  updatedAt: Date;
  author?: SafeAuthor | null;
  _count?: { votes: number };
  votes?: Array<{ id: string }>;
}

function resolveAuthorName(author?: SafeAuthor | null): string {
  const trimmedName = author?.name?.trim();
  if (trimmedName) {
    return trimmedName;
  }
  const trimmedUsername = author?.username?.trim();
  if (trimmedUsername) {
    return trimmedUsername;
  }
  return 'Prospera';
}

@Injectable()
export class RoadmapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async findAll(
    user: RoadmapUser | null | undefined,
    query: RoadmapQueryDto = {},
  ): Promise<RoadmapListResponse> {
    const activeUser = user && user.tokenType !== 'partial' ? user : null;
    const isAdmin = isAdminUser(activeUser, this.configService);
    const sort = query.sort ?? 'votes';

    const where: Prisma.FeatureRequestWhereInput = {
      deletedAt: null,
    };
    if (query.status) {
      where.status = query.status;
    }
    if (query.area) {
      where.area = query.area;
    }

    const orderBy: Prisma.FeatureRequestOrderByWithRelationInput[] =
      sort === 'newest'
        ? [{ createdAt: 'desc' }, { id: 'asc' }]
        : [{ votes: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'asc' }];

    const rows = (await this.prisma.featureRequest.findMany({
      where,
      include: {
        author: { select: AUTHOR_SELECT },
        _count: { select: { votes: true } },
        ...(activeUser
          ? {
              votes: {
                where: { userId: activeUser.id },
                select: { id: true },
              },
            }
          : {}),
      },
      orderBy,
    })) as RoadmapRecord[];

    const items = rows.map((row) =>
      this.toItemResponse(row, activeUser?.id ?? null),
    );

    items.sort((a, b) => {
      if (sort === 'votes' && b.voteCount !== a.voteCount) {
        return b.voteCount - a.voteCount;
      }
      const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

    return {
      isAdmin,
      items,
    };
  }

  async create(
    user: RoadmapUser,
    dto: CreateFeatureRequestDto,
  ): Promise<RoadmapItemResponse> {
    const targetStatus = dto.status ?? FeatureRequestStatus.REQUESTED;
    if (
      targetStatus !== FeatureRequestStatus.REQUESTED &&
      !isAdminUser(user, this.configService)
    ) {
      throw new ForbiddenException(
        'Only admins can create items with a custom status',
      );
    }

    const title = dto.title.trim();
    const description = dto.description.trim();
    const area = dto.area ?? FeatureRequestArea.CORE;

    const created = await this.prisma.$transaction(async (tx) => {
      const item = (await tx.featureRequest.create({
        data: {
          title,
          description,
          area,
          status: targetStatus,
          userId: user.id,
        },
        include: {
          author: { select: AUTHOR_SELECT },
        },
      })) as RoadmapRecord;

      await tx.featureVote.create({
        data: {
          featureRequestId: item.id,
          userId: user.id,
        },
      });

      return item;
    });

    return {
      id: created.id,
      title: created.title,
      description: created.description,
      status: created.status,
      area: created.area,
      voteCount: 1,
      hasVoted: true,
      isAuthor: true,
      authorName: resolveAuthorName(created.author),
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  async toggleVote(userId: string, id: string): Promise<RoadmapVoteResponse> {
    const item = await this.prisma.featureRequest.findFirst({
      where: { id, deletedAt: null },
    });

    if (!item) {
      throw new NotFoundException('Feature request not found');
    }

    if (item.status === FeatureRequestStatus.SHIPPED) {
      throw new BadRequestException('Cannot vote on shipped items');
    }

    const existingVote = await this.prisma.featureVote.findUnique({
      where: {
        featureRequestId_userId: {
          featureRequestId: id,
          userId,
        },
      },
    });

    let hasVoted: boolean;

    if (existingVote) {
      try {
        await this.prisma.featureVote.delete({
          where: { id: existingVote.id },
        });
      } catch (error) {
        if (
          !(
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2025'
          )
        ) {
          throw error;
        }
      }
      hasVoted = false;
    } else {
      try {
        await this.prisma.featureVote.create({
          data: {
            featureRequestId: id,
            userId,
          },
        });
      } catch (error) {
        if (
          !(
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
          )
        ) {
          throw error;
        }
      }
      hasVoted = true;
    }

    const voteCount = await this.prisma.featureVote.count({
      where: { featureRequestId: id },
    });

    return {
      id,
      voteCount,
      hasVoted,
    };
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateFeatureRequestDto,
  ): Promise<RoadmapItemResponse> {
    const existing = await this.prisma.featureRequest.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Feature request not found');
    }

    const data: Prisma.FeatureRequestUpdateInput = {};
    if (dto.title !== undefined) {
      data.title = dto.title.trim();
    }
    if (dto.description !== undefined) {
      data.description = dto.description.trim();
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }
    if (dto.area !== undefined) {
      data.area = dto.area;
    }

    const updated = (await this.prisma.featureRequest.update({
      where: { id },
      data,
      include: {
        author: { select: AUTHOR_SELECT },
        _count: { select: { votes: true } },
        votes: {
          where: { userId },
          select: { id: true },
        },
      },
    })) as RoadmapRecord;

    return this.toItemResponse(updated, userId);
  }

  async remove(user: RoadmapUser, id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.featureRequest.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Feature request not found');
    }

    const isAdmin = isAdminUser(user, this.configService);
    const canAuthorDelete =
      existing.userId !== null &&
      existing.userId === user.id &&
      existing.status === FeatureRequestStatus.REQUESTED;

    if (!isAdmin && !canAuthorDelete) {
      throw new ForbiddenException(
        'You can only delete your own requested items',
      );
    }

    await this.prisma.featureRequest.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { deleted: true };
  }

  private toItemResponse(
    row: RoadmapRecord,
    userId: string | null,
  ): RoadmapItemResponse {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      status: row.status,
      area: row.area,
      voteCount: row._count?.votes ?? 0,
      hasVoted: Boolean(userId && row.votes && row.votes.length > 0),
      isAuthor: Boolean(userId && row.userId !== null && row.userId === userId),
      authorName: resolveAuthorName(row.author),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
