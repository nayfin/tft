import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { enUS } from 'date-fns/locale';
import { AnyFieldConfig, ControlType } from '../utils';
import { CrisprFormComponent } from './form.component';

const options = [
  { label: 'Clay', value: 'CLAY' },
  { label: 'Sandy', value: 'SANDY' },
];

const input: AnyFieldConfig = {
  controlType: ControlType.INPUT,
  controlName: 'f',
  label: 'f',
};
const unit: AnyFieldConfig = {
  controlType: ControlType.UNIT_CONVERSION,
  controlName: 'f',
  label: 'f',
  showUnitSelect: false,
  initialDisplayValueConversion: (stored: unknown) =>
    stored == null ? null : Number(stored) / 2,
  storedValueConversion: (display: unknown) =>
    display == null || display === '' ? null : Number(display) * 2,
};
const autocomplete: AnyFieldConfig = {
  controlType: ControlType.AUTOCOMPLETE,
  controlName: 'f',
  label: 'f',
  options: () => options,
};
const chiplist: AnyFieldConfig = {
  controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
  controlName: 'f',
  label: 'f',
  options: () => options,
};
const subGroup: AnyFieldConfig = {
  controlType: ControlType.SUB_GROUP,
  controlName: 'f',
  fields: [
    { ...input, controlName: 'a' },
    { ...input, controlName: 'b' },
  ],
};
const groupList: AnyFieldConfig = {
  controlType: ControlType.GROUP_LIST,
  controlName: 'f',
  minListLength: 0,
  itemConfig: {
    controlType: ControlType.SUB_GROUP,
    controlName: 'item',
    fields: [
      { ...input, controlName: 'a' },
      { ...autocomplete, controlName: 'c' },
      { ...chiplist, controlName: 'd' },
      { ...unit, controlName: 'u' },
    ],
  },
};

const item = (a: number, i: number) => ({
  a,
  c: { ...options[i] },
  d: [{ ...options[i] }],
  u: 8,
});

/** `[value]`s given in turn. The first is the one the form is created with. `undefined` gives no `[value]`. */
const scenarios: [string, AnyFieldConfig, unknown[]][] = [
  ['input', input, [{ f: 'x' }, { f: 'y' }, { f: 'y' }, {}, { f: null }]],
  ['input loaded later', input, [undefined, { f: 'x' }]],
  ['input, null [value]', input, [{ f: 'x' }, null]],
  ['unit', unit, [{ f: 6 }, { f: 8 }, {}]],
  ['unit loaded later', unit, [undefined, { f: 6 }]],
  ['unit, null entry', unit, [{ f: 6 }, { f: null }]],
  [
    'autocomplete',
    autocomplete,
    [{ f: options[0] }, { f: options[1] }, { f: null }],
  ],
  ['autocomplete loaded later', autocomplete, [undefined, { f: options[0] }]],
  [
    'chiplist',
    chiplist,
    [{ f: [options[0]] }, { f: [options[1]] }, { f: options }, { f: null }],
  ],
  ['chiplist loaded later', chiplist, [undefined, { f: [options[0]] }]],
  [
    'sub group',
    subGroup,
    [{ f: { a: 1, b: 2 } }, { f: { a: 3, b: 2 } }, { f: { a: 4, b: 5 } }],
  ],
  ['sub group loaded later', subGroup, [undefined, { f: { a: 1, b: 2 } }]],
  [
    'group list',
    groupList,
    [{ f: [item(1, 0)] }, { f: [item(2, 1)] }, { f: [item(2, 1), item(3, 0)] }],
  ],
  ['group list loaded later', groupList, [undefined, { f: [item(1, 0)] }]],
];

/**
 * What `(valueChanges)` emits for each scenario: for each `[value]`, runs of [times, emission]. The first run of each
 * scenario is what loading the form emits: every field emits as it renders (a chiplist and an autocomplete twice), always
 * with the complete value. A later `[value]` emits once for each control it changed.
 */
const expected: Record<string, [number, unknown][][]> = {
  input: [[[1, { f: 'x' }]], [[1, { f: 'y' }]], [], [], [[1, { f: null }]]],
  'input loaded later': [[[1, { f: null }]], [[1, { f: 'x' }]]],
  'input, null [value]': [[[1, { f: 'x' }]], []],
  unit: [[[1, { f: 6 }]], [[1, { f: 8 }]], []],
  'unit loaded later': [[[1, { f: null }]], [[1, { f: 6 }]]],
  'unit, null entry': [[[1, { f: 6 }]], [[1, { f: null }]]],
  autocomplete: [
    [[2, { f: 'CLAY' }]],
    [[1, { f: 'SANDY' }]],
    [[1, { f: null }]],
  ],
  'autocomplete loaded later': [[[2, { f: null }]], [[1, { f: 'CLAY' }]]],
  chiplist: [
    [[3, { f: ['CLAY'] }]],
    [[1, { f: ['SANDY'] }]],
    [[1, { f: ['CLAY', 'SANDY'] }]],
    [[1, { f: [] }]],
  ],
  'chiplist loaded later': [
    [
      [1, { f: null }],
      [2, { f: [] }],
    ],
    [[1, { f: ['CLAY'] }]],
  ],
  'sub group': [
    [[3, { f: { a: 1, b: 2 } }]],
    [[1, { f: { a: 3, b: 2 } }]],
    [[2, { f: { a: 4, b: 5 } }]],
  ],
  'sub group loaded later': [
    [[3, { f: { a: null, b: null } }]],
    [[2, { f: { a: 1, b: 2 } }]],
  ],
  'group list': [
    [[8, { f: [{ a: 1, c: 'CLAY', d: ['CLAY'], u: 8 }] }]],
    [[3, { f: [{ a: 2, c: 'SANDY', d: ['SANDY'], u: 8 }] }]],
    [
      [
        15,
        {
          f: [
            { a: 2, c: 'SANDY', d: ['SANDY'], u: 8 },
            { a: 3, c: 'CLAY', d: ['CLAY'], u: 8 },
          ],
        },
      ],
    ],
  ],
  'group list loaded later': [
    [[1, { f: [] }]],
    [[8, { f: [{ a: 1, c: 'CLAY', d: ['CLAY'], u: 8 }] }]],
  ],
};

describe('CrisprFormComponent (valueChanges) for [value]', () => {
  jest.setTimeout(30000);
  let fixture: ComponentFixture<CrisprFormComponent>;

  async function settle() {
    for (let i = 0; i < 4; i++) {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CrisprFormComponent],
      providers: [{ provide: MAT_DATE_LOCALE, useValue: enUS }],
    }).compileComponents();
  });

  afterEach(() => fixture.nativeElement.remove());

  it.each(scenarios)('%s', async (name, field, values) => {
    const log: unknown[] = [];
    const [first, ...later] = values;
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', { fields: [field] });
    if (first !== undefined) fixture.componentRef.setInput('value', first);
    fixture.componentInstance.valueChanges.subscribe((v) =>
      log.push(JSON.parse(JSON.stringify(v)))
    );
    document.body.appendChild(fixture.nativeElement);
    await settle();
    const steps = [log.splice(0)];
    for (const value of later) {
      fixture.componentRef.setInput('value', value);
      await settle();
      steps.push(log.splice(0));
    }
    expect(steps).toEqual(
      expected[name].map((runs) =>
        runs.flatMap(([times, emission]) => Array(times).fill(emission))
      )
    );
  });
});
