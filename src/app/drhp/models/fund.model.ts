export interface FundEntry {
  company: string;
  upload_date: string;
  uploader_name: string;
  status: 'New' | 'Processing' | 'Validation Required' | 'Completed';
  pdf_filename: string;
  toc_verified: boolean;
  processing: boolean;
}

export interface AgentThinking {
  agentType: 'Extractor' | 'Validator';
  currentTask: string;
  reasoning: string;
  confidence: number;
  currentField: string;
  sourceSection: string;
  status: 'thinking' | 'extracting' | 'validating' | 'complete';
}

export interface ExtractionProgress {
  field: string;
  value?: string;
  confidence: number;
  status: 'pending' | 'extracting' | 'validating' | 'complete' | 'flagged';
  validatorNotes?: string;
}

export interface TOCEntry {
  'TOC Tag ID': string;
  'Section No. (Roman)': string;
  'Section': string;
  'Sub-section': string;
  'Start Page#': number | null;
  'End Page#': number | null;
}
