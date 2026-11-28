import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ZodError } from 'zod';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Exceptions');

  catch(exception: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const req = host.switchToHttp().getRequest();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong';
    let details: any = undefined;

    if (exception instanceof ZodError) {
      status = 400; code = 'VALIDATION_ERROR'; message = 'Validation failed';
      details = exception.issues.map((i) => ({ field: i.path.join('.'), issue: i.message }));
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r: any = exception.getResponse();
      message = typeof r === 'string' ? r : Array.isArray(r?.message) ? r.message.join('; ') : r?.message || exception.message;
      code = ({ 400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 429: 'RATE_LIMITED' } as any)[status] || 'ERROR';
    } else if (exception?.code === 'P2002') {
      status = 409; code = 'CONFLICT'; message = 'A record with these unique values already exists';
    } else if (exception?.code === 'P2025') {
      status = 404; code = 'NOT_FOUND'; message = 'Record not found';
    } else if (exception?.code === 'P2003') {
      status = 409; code = 'CONFLICT'; message = 'This record is referenced by other records';
    } else {
      this.log.error(`${req.method} ${req.url} - ${exception?.stack || exception}`);
    }
    res.status(status).json({ error: { code, message, details, requestId: req.id } });
  }
}
