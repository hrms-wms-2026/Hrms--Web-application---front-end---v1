import { IMPORT_MAX_FILE_BYTES } from '../../models/bulk-import.model';
import { rosterFileProblem } from './import-dropzone.component';

const file = (name: string, size: number): File => {
  const made = new File(['x'], name);
  Object.defineProperty(made, 'size', { value: size });
  return made;
};

describe('rosterFileProblem', () => {
  it('takes Excel and CSV files up to the limit', () => {
    expect(rosterFileProblem(file('team.XLSX', 10))).toBeNull();
    expect(rosterFileProblem(file('team.csv', IMPORT_MAX_FILE_BYTES))).toBeNull();
  });

  it('says what is wrong with any other file', () => {
    expect(rosterFileProblem(file('team.pdf', 10))).toContain('.xlsx');
    expect(rosterFileProblem(file('team.csv', 0))).toContain('empty');
    expect(rosterFileProblem(file('team.csv', IMPORT_MAX_FILE_BYTES + 1))).toContain('5 MB');
  });
});
