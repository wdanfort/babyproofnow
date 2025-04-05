declare module 'multer' {
  import { Request } from 'express';
  
  namespace multer {
    interface File {
      fieldname: string;
      originalname: string;
      encoding: string;
      mimetype: string;
      size: number;
      destination: string;
      filename: string;
      path: string;
      buffer: Buffer;
    }
    
    interface Options {
      dest?: string;
      storage?: any;
      limits?: {
        fieldNameSize?: number;
        fieldSize?: number;
        fields?: number;
        fileSize?: number;
        files?: number;
        parts?: number;
        headerPairs?: number;
      };
      fileFilter?(req: Request, file: File, callback: (error: Error | null, acceptFile: boolean) => void): void;
      preservePath?: boolean;
    }
  }
  
  interface Multer {
    (options?: multer.Options): any;
    diskStorage(options: any): any;
    memoryStorage(): any;
    single(fieldName: string): any;
    array(fieldName: string, maxCount?: number): any;
    fields(fields: Array<{name: string, maxCount?: number}>): any;
    none(): any;
  }
  
  const multer: Multer;
  
  export = multer;
}

// Extend Express Request interface to include file(s) from multer
declare global {
  namespace Express {
    interface Request {
      file?: multer.File;
      files?: {
        [fieldname: string]: multer.File[]
      } | multer.File[];
    }
  }
}