import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';
import { GlobalExceptionFilter } from './http-exception.filter';

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  let statusMock: jest.Mock;
  let jsonMock: jest.Mock;
  let host: ArgumentsHost;

  beforeEach(() => {
    filter = new GlobalExceptionFilter();
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });

    host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock }),
        getRequest: () => ({ url: '/api/v1/transactions/import' }),
      }),
    } as unknown as ArgumentsHost;
  });

  it('honors numeric status on Express errors such as PayloadTooLargeError (413)', () => {
    const payloadError = Object.assign(new Error('request entity too large'), {
      name: 'PayloadTooLargeError',
      status: 413,
      statusCode: 413,
    });

    filter.catch(payloadError, host);

    expect(statusMock).toHaveBeenCalledWith(413);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        error: {
          statusCode: 413,
          message: 'request entity too large',
          error: 'PayloadTooLargeError',
        },
        meta: expect.objectContaining({
          path: '/api/v1/transactions/import',
        }),
      }),
    );
  });

  it('formats standard NestJS HttpException responses', () => {
    filter.catch(new BadRequestException('Invalid payload'), host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Invalid payload',
        }),
      }),
    );
  });

  it('falls back to 500 for plain Error without numeric status', () => {
    filter.catch(new Error('Unexpected crash'), host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        error: {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message: 'Unexpected crash',
          error: 'Internal Server Error',
        },
      }),
    );
  });
});
