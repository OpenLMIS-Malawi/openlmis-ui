export type AuthType = 'BASIC' | 'BEARER';

type Credentials = {
  type?: AuthType | null;
  username?: string | null;
  password?: string | null;
  token?: string | null;
};

export type ConfigurationDetail = {
  id: string;
  name: string;
  targetUrl: string;
  authenticationDetails?: Credentials | null;
};

export type Configuration = Omit<ConfigurationDetail, 'authenticationDetails'> & {
  authenticationDetails?: { type: AuthType };
};

export type Schedule = {
  id: string;
  programId?: string | null;
  cronExpression: string;
  description?: string | null;
  configuration: Configuration;
};

export type ExecutionStatus = 'STARTED' | 'PENDING' | 'SUCCESS' | 'ERROR';

export type Execution = {
  id: string;
  targetUrl?: string | null;
  manualExecution: boolean;
  processingPeriodId?: string | null;
  status: ExecutionStatus;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  userId?: string | null;
  response?: {
    responseDate?: string | null;
    statusCode: number;
    body?: string | null;
  } | null;
};

export type QueueEntry = {
  executionTime: string;
  processingPeriodId?: string | null;
  userId?: string | null;
  description?: string | null;
};

export type ListParams = { page: number; size: number; sort: string };
