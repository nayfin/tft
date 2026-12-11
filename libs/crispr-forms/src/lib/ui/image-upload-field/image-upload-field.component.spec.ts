import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  FormControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { By } from '@angular/platform-browser';
import { MatTooltip } from '@angular/material/tooltip';
import { of } from 'rxjs';
import { getErrorMessage } from '@tft/form-validation-handler';
import imageCompression from 'browser-image-compression';
import { ImageUploadFieldConfig, ControlType } from '../../utils';
import { ImageUploadFieldComponent } from './image-upload-field.component';
import { present, query } from '../../../test-helpers';
import { renderImageFit } from './render-image-fit';

// the real library needs canvas and workers, tests control when (and how) a compression finishes instead
jest.mock('browser-image-compression', () => {
  const compress = jest.fn();
  return {
    __esModule: true,
    default: Object.assign(compress, {
      getDataUrlFromFile: jest.fn(async () => 'data:image/png;base64,AA'),
    }),
  };
});

// jsdom has no canvas, tests decide what the render returns
jest.mock('./render-image-fit', () => ({ renderImageFit: jest.fn() }));

describe('ImageUploadFieldComponent', () => {
  let component: ImageUploadFieldComponent;
  let fixture: ComponentFixture<ImageUploadFieldComponent>;
  let group: FormGroup;

  const config: ImageUploadFieldConfig = {
    controlName: 'field',
    controlType: ControlType.IMAGE_UPLOAD,
    label: 'Avatar',
    acceptedTypes: 'image/*',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageUploadFieldComponent],
    }).compileComponents();

    group = new FormGroup({ field: new FormControl(null) });
    fixture = TestBed.createComponent(ImageUploadFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the label', () => {
    expect(fixture.nativeElement.textContent).toContain('Avatar');
  });

  describe('layout', () => {
    const INITIAL_URL = 'https://example.com/avatar.png';
    const OTHER_URL = 'https://example.com/other.png';
    const PLACEHOLDER_URL = 'https://example.com/placeholder.png';

    interface SetUp {
      el: HTMLElement;
      fixture: ComponentFixture<ImageUploadFieldComponent>;
      component: ImageUploadFieldComponent;
      control: FormControl;
    }

    /** Renders the field with the given config overrides and, optionally, an initial value (which shows the image) */
    async function setUp(
      overrides: Partial<ImageUploadFieldConfig> = {},
      value?: string,
      controlValidators: ValidatorFn[] = []
    ): Promise<SetUp> {
      const control = new FormControl(null, controlValidators);
      const layoutFixture = TestBed.createComponent(ImageUploadFieldComponent);
      layoutFixture.componentRef.setInput('config', {
        ...config,
        ...overrides,
      });
      layoutFixture.componentRef.setInput(
        'group',
        new FormGroup({ field: control })
      );
      if (value) {
        layoutFixture.componentRef.setInput('value', value);
      }
      await layoutFixture.whenStable();
      return {
        el: layoutFixture.nativeElement as HTMLElement,
        fixture: layoutFixture,
        component: layoutFixture.componentInstance,
        control,
      };
    }

    const maybe = (el: HTMLElement, selector: string) =>
      el.querySelector<HTMLButtonElement>(selector);
    const imageButton = (el: HTMLElement) =>
      query<HTMLButtonElement>(el, '.image-button');
    const action = (el: HTMLElement, icon: string) =>
      Array.from(
        el.querySelectorAll<HTMLButtonElement>('.actions button')
      ).find(
        (button) =>
          button.querySelector('mat-icon')?.textContent?.trim() === icon
      );
    const fileInput = (el: HTMLElement) =>
      query<HTMLInputElement>(el, 'input[type="file"]');
    /** The text a user sees on the button: its content without the icon ligature */
    const visibleText = (button: HTMLElement) => {
      const copy = button.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('mat-icon').forEach((icon) => icon.remove());
      return copy.textContent?.trim();
    };

    describe('empty, without a placeholder', () => {
      it('shows the dropzone and only the Select button', async () => {
        const { el } = await setUp();

        expect(maybe(el, '.drop-container')).toBeTruthy();
        // the Select button is inside the dropzone, under its text
        const buttons = el.querySelectorAll('.drop-container button');
        expect(buttons.length).toBe(1);
        expect(visibleText(buttons[0] as HTMLElement)).toBe('Select image');
        expect(buttons[0].getAttribute('aria-label')).toBe(
          'Select image Avatar'
        );
        expect(maybe(el, '.image-button')).toBeNull();
        expect(maybe(el, '.actions')).toBeNull();
      });

      it('shows the dropzone text exactly as configured, with an add-photo icon, and a stroked Select button with an upload icon', async () => {
        const { el } = await setUp({ dropZoneText: 'Drop a Photo Here' });

        const dropzone = query(el, '.drop-container');
        expect(query(dropzone, '.drop-text').textContent?.trim()).toBe(
          'Drop a Photo Here'
        );
        expect(query(dropzone, '.drop-icon').textContent?.trim()).toBe(
          'add_photo_alternate'
        );
        const select = query(dropzone, 'button');
        expect(select.classList).toContain('mat-mdc-outlined-button');
        expect(query(select, 'mat-icon').textContent?.trim()).toBe('upload');
      });

      it('shows selectButtonText on the Select button', async () => {
        const { el } = await setUp({ selectButtonText: 'Choose photo' });

        const button = query(el, '.button-container button');
        expect(visibleText(button)).toBe('Choose photo');
        expect(button.getAttribute('aria-label')).toBe('Choose photo Avatar');
      });

      it('has no Clear button, even with showClearFilesButton', async () => {
        const { el } = await setUp({ showClearFilesButton: true });

        expect(action(el, 'delete')).toBeUndefined();
        expect(el.textContent).not.toContain('Remove image');
      });

      it('opens the file picker from the Select button', async () => {
        const { el } = await setUp();
        const click = jest.spyOn(fileInput(el), 'click');

        query(el, '.button-container button').click();

        expect(click).toHaveBeenCalledTimes(1);
      });

      it('disables the Select button when disabled', async () => {
        const { el } = await setUp({ disabledCallback: () => of(true) });

        expect(
          query<HTMLButtonElement>(el, '.button-container button').disabled
        ).toBe(true);
      });
    });

    describe('empty, with a placeholder', () => {
      it('fills the box with the placeholder as a button, and the edit action is named after editButtonText and the label', async () => {
        const { el } = await setUp({ placeholderImageUrl: PLACEHOLDER_URL });

        const button = imageButton(el);
        expect(button.type).toBe('button');
        expect(query(button, 'img').getAttribute('src')).toBe(PLACEHOLDER_URL);
        expect(maybe(el, '.drop-container')).toBeNull();
        // the edit action is the keyboard and screen reader path to the same thing
        expect(
          el.querySelectorAll('[aria-label="Change image Avatar"]').length
        ).toBe(1);
        expect(
          present(action(el, 'edit'), 'edit').getAttribute('aria-label')
        ).toBe('Change image Avatar');
      });

      it('takes the image button out of the tab order and out of the accessibility tree', async () => {
        const { el } = await setUp({ placeholderImageUrl: PLACEHOLDER_URL });

        expect(imageButton(el).getAttribute('tabindex')).toBe('-1');
        expect(imageButton(el).getAttribute('aria-hidden')).toBe('true');
      });

      it('has no Select button and no Clear button', async () => {
        const { el } = await setUp({ placeholderImageUrl: PLACEHOLDER_URL });

        expect(maybe(el, '.button-container')).toBeNull();
        expect(action(el, 'delete')).toBeUndefined();
        expect(action(el, 'undo')).toBeUndefined();
        // the edit action is there, for hover and focus
        expect(action(el, 'edit')).toBeTruthy();
      });

      it('never makes the placeholder the control value', async () => {
        const { control, component } = await setUp({
          placeholderImageUrl: PLACEHOLDER_URL,
        });

        expect(control.value).toBeNull();
        expect(component.controlValue()).toBeNull();
      });

      it('opens the file picker when the image button is clicked', async () => {
        const { el } = await setUp({ placeholderImageUrl: PLACEHOLDER_URL });
        const click = jest.spyOn(fileInput(el), 'click');

        imageButton(el).click();

        expect(click).toHaveBeenCalledTimes(1);
      });

      it('uses editButtonText for the names and the edit tooltip', async () => {
        const { el, fixture } = await setUp({
          placeholderImageUrl: PLACEHOLDER_URL,
          editButtonText: 'Pick a photo',
        });

        const edit = present(action(el, 'edit'), 'the edit button');
        expect(edit.getAttribute('aria-label')).toBe('Pick a photo Avatar');
        const tooltip = fixture.debugElement
          .queryAll(By.directive(MatTooltip))
          .map((debug) => debug.injector.get(MatTooltip))
          .find((each) => each.message === 'Pick a photo');
        expect(tooltip).toBeTruthy();
      });

      it('shows the image, not the placeholder, once the field has a value', async () => {
        const { el } = await setUp(
          { placeholderImageUrl: PLACEHOLDER_URL },
          INITIAL_URL
        );

        expect(query(imageButton(el), 'img').getAttribute('src')).toBe(
          INITIAL_URL
        );
      });

      it('disables the image button and removes the actions when disabled', async () => {
        const { el } = await setUp({
          placeholderImageUrl: PLACEHOLDER_URL,
          disabledCallback: () => of(true),
        });

        expect(imageButton(el).disabled).toBe(true);
        expect(maybe(el, '.actions')).toBeNull();
      });
    });

    describe('filled', () => {
      it('shows the image in a button that has no nested button, and no button row', async () => {
        const { el } = await setUp({}, INITIAL_URL);

        const button = imageButton(el);
        expect(button.type).toBe('button');
        expect(query(button, 'img').getAttribute('src')).toBe(INITIAL_URL);
        expect(button.querySelector('button')).toBeNull();
        expect(button.getAttribute('tabindex')).toBe('-1');
        expect(button.getAttribute('aria-hidden')).toBe('true');
        expect(
          el.querySelectorAll('[aria-label="Change image Avatar"]').length
        ).toBe(1);
        expect(maybe(el, '.button-container')).toBeNull();
        expect(maybe(el, '.drop-container')).toBeNull();
      });

      it('puts the actions next to the image button, not inside it', async () => {
        const { el } = await setUp({}, INITIAL_URL);

        const actions = query(el, '.actions');
        expect(imageButton(el).contains(actions)).toBe(false);
        expect(imageButton(el).parentElement).toBe(actions.parentElement);
      });

      it('has an edit action and, by default, a Clear action, named text + label', async () => {
        const { el } = await setUp({}, INITIAL_URL);

        expect(
          present(action(el, 'edit'), 'edit').getAttribute('aria-label')
        ).toBe('Change image Avatar');
        expect(
          present(action(el, 'delete'), 'delete').getAttribute('aria-label')
        ).toBe('Remove image Avatar');
      });

      it('uses clearFilesButtonText for the Clear action', async () => {
        const { el } = await setUp(
          { clearFilesButtonText: 'Remove' },
          INITIAL_URL
        );

        expect(
          present(action(el, 'delete'), 'delete').getAttribute('aria-label')
        ).toBe('Remove Avatar');
      });

      it('hides the Clear action when showClearFilesButton is false', async () => {
        const { el } = await setUp(
          { showClearFilesButton: false },
          INITIAL_URL
        );

        expect(action(el, 'delete')).toBeUndefined();
        expect(action(el, 'edit')).toBeTruthy();
      });

      it('gives every action a tooltip with its text', async () => {
        const { fixture } = await setUp({ showResetButton: true }, INITIAL_URL);
        // the Reset action only exists once the value differs from the initial one
        fixture.componentInstance.control()?.patchValue(OTHER_URL);
        await fixture.whenStable();

        const messages = fixture.debugElement
          .queryAll(By.directive(MatTooltip))
          .map((debug) => debug.injector.get(MatTooltip).message);
        expect(messages).toEqual([
          'Change image',
          'Remove image',
          'Undo changes',
        ]);
      });

      it('opens the file picker from the image button and from the edit action', async () => {
        const { el } = await setUp({}, INITIAL_URL);
        const click = jest.spyOn(fileInput(el), 'click');

        imageButton(el).click();
        present(action(el, 'edit'), 'edit').click();

        expect(click).toHaveBeenCalledTimes(2);
      });

      it('clears the control from the Clear action', async () => {
        const { el, control, fixture } = await setUp({}, INITIAL_URL);

        present(action(el, 'delete'), 'delete').click();
        await fixture.whenStable();

        expect(control.value).toBeNull();
        expect(maybe(el, '.drop-container')).toBeTruthy();
      });

      it('shows the image, not the placeholder, when both exist', async () => {
        const { el } = await setUp(
          { placeholderImageUrl: PLACEHOLDER_URL },
          INITIAL_URL
        );

        expect(el.querySelectorAll('img').length).toBe(1);
      });

      it('replaces the image when a file is dropped on it', async () => {
        const { el, component } = await setUp({}, INITIAL_URL);
        const filesChanged = jest
          .spyOn(component, 'filesChanged')
          .mockImplementation();
        const dropped = [new File(['x'], 'dropped.png', { type: 'image/png' })];
        const drop = new Event('drop', { bubbles: true, cancelable: true });
        Object.defineProperty(drop, 'dataTransfer', {
          value: { files: dropped },
        });

        query(el, '.image-box').dispatchEvent(drop);

        expect(filesChanged).toHaveBeenCalledWith(dropped);
        expect(drop.defaultPrevented).toBe(true);
      });

      it('has no actions, and a disabled image button, when disabled', async () => {
        const { el } = await setUp(
          { disabledCallback: () => of(true) },
          INITIAL_URL
        );

        expect(imageButton(el).disabled).toBe(true);
        expect(maybe(el, '.actions')).toBeNull();
      });
    });

    describe('Reset action', () => {
      it('is hidden by default, even when the value differs from the initial value', async () => {
        const { el, control, fixture } = await setUp({}, INITIAL_URL);
        control.patchValue(OTHER_URL);
        await fixture.whenStable();

        expect(action(el, 'undo')).toBeUndefined();
      });

      it('is hidden while the value is still the initial value', async () => {
        const { el } = await setUp({ showResetButton: true }, INITIAL_URL);

        expect(action(el, 'undo')).toBeUndefined();
      });

      it('is hidden without an initial value', async () => {
        const { el } = await setUp({ showResetButton: true });

        expect(action(el, 'undo')).toBeUndefined();
      });

      it('shows once the value differs from the initial value, named text + label', async () => {
        const { el, control, fixture } = await setUp(
          { showResetButton: true, resetFilesButtonText: 'Undo' },
          INITIAL_URL
        );
        control.patchValue(OTHER_URL);
        await fixture.whenStable();

        expect(
          present(action(el, 'undo'), 'undo').getAttribute('aria-label')
        ).toBe('Undo Avatar');
      });

      describe('in an empty field without a placeholder', () => {
        it('is a text button next to Select in the dropzone once the image is cleared', async () => {
          const { el, control, fixture } = await setUp(
            { showResetButton: true, resetFilesButtonText: 'Undo' },
            INITIAL_URL
          );
          control.patchValue(null);
          await fixture.whenStable();

          const buttons = Array.from(
            el.querySelectorAll<HTMLButtonElement>(
              '.drop-container .button-container button'
            )
          );
          expect(
            buttons.map((button) => button.getAttribute('aria-label'))
          ).toEqual(['Undo Avatar', 'Select image Avatar']);
          const reset = buttons[0];
          expect(visibleText(reset)).toBe('Undo');
          expect(query(reset, 'mat-icon').textContent?.trim()).toBe('undo');
          expect(reset.classList).toContain('mat-mdc-button');
        });

        it('restores the initial value', async () => {
          const { el, control, fixture } = await setUp(
            { showResetButton: true },
            INITIAL_URL
          );
          control.patchValue(null);
          await fixture.whenStable();

          query(el, '.drop-container button').click();
          await fixture.whenStable();

          expect(control.value).toBe(INITIAL_URL);
          expect(maybe(el, '.drop-container')).toBeNull();
        });

        it('is not shown without showResetButton, or while there is nothing to restore', async () => {
          const withoutOption = await setUp({}, INITIAL_URL);
          withoutOption.control.patchValue(null);
          await withoutOption.fixture.whenStable();
          expect(
            withoutOption.el.querySelectorAll('.drop-container button').length
          ).toBe(1);

          const withoutInitial = await setUp({ showResetButton: true });
          expect(
            withoutInitial.el.querySelectorAll('.drop-container button').length
          ).toBe(1);
        });

        it('is disabled when disabled', async () => {
          const { el, control, fixture } = await setUp(
            { showResetButton: true, disabledCallback: () => of(true) },
            INITIAL_URL
          );
          control.patchValue(null);
          await fixture.whenStable();

          const buttons = el.querySelectorAll<HTMLButtonElement>(
            '.drop-container button'
          );
          expect(buttons.length).toBe(2);
          buttons.forEach((button) => expect(button.disabled).toBe(true));
        });
      });

      it('restores the initial value and hides again', async () => {
        const { el, control, fixture } = await setUp(
          { showResetButton: true },
          INITIAL_URL
        );
        control.patchValue(OTHER_URL);
        await fixture.whenStable();

        present(action(el, 'undo'), 'undo').click();
        await fixture.whenStable();

        expect(control.value).toBe(INITIAL_URL);
        expect(action(el, 'undo')).toBeUndefined();
      });
    });

    describe('showing the actions', () => {
      it('is on hover or focus by default', async () => {
        const { el } = await setUp({}, INITIAL_URL);

        expect(query(el, '.image-box').classList).not.toContain(
          'actions-always'
        );
      });

      it('is permanent with actionsVisibility always', async () => {
        const { el } = await setUp(
          { actionsVisibility: 'always' },
          INITIAL_URL
        );

        expect(query(el, '.image-box').classList).toContain('actions-always');
      });
    });

    describe('inline variant', () => {
      const compress = imageCompression as unknown as jest.Mock;
      const selectedFiles = () =>
        ({
          0: new File(['pixels'], 'photo.png', { type: 'image/png' }),
          length: 1,
        } as unknown as FileList);

      it('has no mat-form-field, unlike the field variant', async () => {
        const field = await setUp({}, INITIAL_URL);
        const inline = await setUp({ variant: 'inline' }, INITIAL_URL);

        expect(maybe(field.el, 'mat-form-field')).toBeTruthy();
        expect(maybe(inline.el, 'mat-form-field')).toBeNull();
        expect(maybe(inline.el, 'mat-label')).toBeNull();
        expect(query(inline.el, '.image-box').classList).toContain(
          'inline-box'
        );
      });

      it('sizes the box from imagePreviewHeight, or from aspectRatio when set', async () => {
        const byHeight = await setUp(
          { variant: 'inline', imagePreviewHeight: '180px' },
          INITIAL_URL
        );
        const byRatio = await setUp(
          {
            variant: 'inline',
            imagePreviewHeight: '180px',
            aspectRatio: 16 / 9,
          },
          INITIAL_URL
        );

        const heightBox = query(byHeight.el, '.image-box');
        expect(heightBox.style.height).toBe('180px');
        expect(heightBox.style.getPropertyValue('aspect-ratio')).toBe('');
        const ratioBox = query(byRatio.el, '.image-box');
        expect(ratioBox.style.height).toBe('');
        expect(ratioBox.style.getPropertyValue('aspect-ratio')).toBe(
          String(16 / 9)
        );
      });

      it('sizes an empty dropzone the same way', async () => {
        const { el } = await setUp({ variant: 'inline', aspectRatio: 3 });

        const box = query(el, '.image-box');
        expect(box.classList).toContain('inline-box');
        expect(box.style.getPropertyValue('aspect-ratio')).toBe('3');
        expect(maybe(el, '.drop-container')).toBeTruthy();
      });

      it('leaves the field variant sizing alone without an aspectRatio', async () => {
        const { el } = await setUp({}, INITIAL_URL);

        const box = query(el, '.image-box');
        expect(box.style.getPropertyValue('aspect-ratio')).toBe('');
        expect(box.classList).not.toContain('inline-box');
        expect(box.classList).toContain('fitted');
      });

      it('hides the label by default and shows it with showLabel', async () => {
        const hidden = await setUp({ variant: 'inline' }, INITIAL_URL);
        const shown = await setUp(
          { variant: 'inline', showLabel: true },
          INITIAL_URL
        );

        expect(hidden.el.querySelector('.inline-label')).toBeNull();
        expect(hidden.el.textContent).not.toContain('Avatar');
        expect(query(shown.el, '.inline-label').textContent?.trim()).toBe(
          'Avatar'
        );
      });

      it('names the actions, and the empty field buttons, after the label even when it is hidden', async () => {
        const filled = await setUp(
          { variant: 'inline', showResetButton: true },
          INITIAL_URL
        );
        filled.control.patchValue(OTHER_URL);
        await filled.fixture.whenStable();
        const empty = await setUp({ variant: 'inline' });

        const names = Array.from(
          filled.el.querySelectorAll('.actions button')
        ).map((button) => button.getAttribute('aria-label'));
        expect(names).toEqual([
          'Change image Avatar',
          'Remove image Avatar',
          'Undo changes Avatar',
        ]);
        expect(
          query(empty.el, '.drop-container button').getAttribute('aria-label')
        ).toContain('Avatar');
      });

      it('shows a placeholder as in the field variant', async () => {
        const { el, control } = await setUp({
          variant: 'inline',
          placeholderImageUrl: PLACEHOLDER_URL,
        });

        expect(query(el, '.image-button img').getAttribute('src')).toBe(
          PLACEHOLDER_URL
        );
        expect(control.value).toBeNull();
        expect(maybe(el, '.drop-container')).toBeNull();
      });

      it('shows a required error under the box once the control is touched', async () => {
        const { el, control, fixture } = await setUp(
          { variant: 'inline' },
          undefined,
          [Validators.required]
        );
        expect(maybe(el, 'p.tft-control-error')).toBeNull();

        control.markAsTouched();
        control.updateValueAndValidity();
        await fixture.whenStable();

        const error = query(el, 'p.tft-control-error');
        expect(error.textContent).toContain('required');
        // under the box, inside the field's own root
        const root = query(el, '.inline-field');
        expect(root.contains(error)).toBe(true);
        const box = query(el, '.ui-container');
        expect(
          box.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      });

      it('shows the hint under the box until there is an error', async () => {
        const { el, control, fixture } = await setUp(
          { variant: 'inline', hint: 'Max 5 MB' },
          undefined,
          [Validators.required]
        );
        expect(query(el, '.inline-hint').textContent).toContain('Max 5 MB');

        control.markAsTouched();
        control.updateValueAndValidity();
        await fixture.whenStable();

        expect(maybe(el, '.inline-hint')).toBeNull();
        expect(maybe(el, 'p.tft-control-error')).toBeTruthy();
      });

      it('reserves the line under the box only when there is a hint or a validator', async () => {
        const plain = await setUp({ variant: 'inline' }, INITIAL_URL);
        const withHint = await setUp(
          { variant: 'inline', hint: 'Max 5 MB' },
          INITIAL_URL
        );
        const withValidator = await setUp(
          { variant: 'inline', validators: [Validators.required] },
          INITIAL_URL
        );

        expect(query(plain.el, '.inline-field').classList).not.toContain(
          'inline-reserved'
        );
        expect(query(withHint.el, '.inline-field').classList).toContain(
          'inline-reserved'
        );
        expect(query(withValidator.el, '.inline-field').classList).toContain(
          'inline-reserved'
        );
      });

      it('marks the box invalid once the control is invalid and touched, not before', async () => {
        const { el, control, fixture } = await setUp(
          { variant: 'inline', placeholderImageUrl: PLACEHOLDER_URL },
          undefined,
          [Validators.required]
        );
        expect(query(el, '.image-box').classList).not.toContain('invalid');

        control.markAsTouched();
        control.updateValueAndValidity();
        await fixture.whenStable();

        expect(query(el, '.image-box').classList).toContain('invalid');
      });

      it('marks the dropzone invalid too, and clears the mark when an image is set', async () => {
        const { el, control, fixture } = await setUp(
          { variant: 'inline' },
          undefined,
          [Validators.required]
        );
        control.markAsTouched();
        control.updateValueAndValidity();
        await fixture.whenStable();
        expect(query(el, '.image-box').classList).toContain('invalid');

        control.setValue(INITIAL_URL);
        await fixture.whenStable();

        expect(query(el, '.image-box').classList).not.toContain('invalid');
      });

      it('does not mark the box invalid while an image is processing', async () => {
        compress.mockReset();
        compress.mockImplementation(() => new Promise<File>(() => undefined));
        const { el, component, fixture } = await setUp(
          {
            variant: 'inline',
            compressImage: true,
            targetCompressedImageFileSizeMb: 0,
            minCompressionThresholdMb: 0,
          },
          undefined,
          [Validators.required]
        );

        component.filesChanged(selectedFiles());
        await fixture.whenStable();

        expect(query(el, '.image-box').classList).not.toContain('invalid');
      });

      describe('while processing', () => {
        beforeEach(() => {
          compress.mockReset();
          compress.mockImplementation(() => new Promise<File>(() => undefined));
        });
        const compressing = {
          variant: 'inline',
          compressImage: true,
          targetCompressedImageFileSizeMb: 0,
          minCompressionThresholdMb: 0,
        } as const;

        it('keeps the box and puts a scrim with the progress indicator over the placeholder', async () => {
          const { el, component, fixture } = await setUp({
            ...compressing,
            placeholderImageUrl: PLACEHOLDER_URL,
          });

          component.filesChanged(selectedFiles());
          await fixture.whenStable();

          const box = query(el, '.image-box');
          expect(query(box, '.processing-scrim')).toBeTruthy();
          expect(
            query(box, '.processing-scrim mat-progress-spinner')
          ).toBeTruthy();
          expect(query(box, '[data-testid="image-processing"]')).toBe(
            query(box, '.processing-scrim')
          );
          // a status region announces its text, so the file name is text in it, not an aria-label
          expect(query(box, '.processing-scrim').textContent?.trim()).toBe(
            'Compressing: photo.png'
          );
          // the placeholder is still there, under the scrim
          expect(query(box, 'img').getAttribute('src')).toBe(PLACEHOLDER_URL);
          expect(maybe(el, 'crispr-selected-file')).toBeNull();
        });

        it('keeps the dropzone under the scrim, and out of reach', async () => {
          const { el, component, fixture } = await setUp(compressing);

          component.filesChanged(selectedFiles());
          await fixture.whenStable();

          expect(query(el, '.image-box .processing-scrim')).toBeTruthy();
          const dropzone = query(el, '.drop-container');
          expect(dropzone.closest('[inert]')).toBeTruthy();
        });

        const flush = async (fixture: ComponentFixture<unknown>) => {
          await fixture.whenStable();
          await new Promise((resolve) => setTimeout(resolve, 0));
          await fixture.whenStable();
        };

        it('keeps the image that was there under the scrim, though the control is cleared', async () => {
          const { el, control, component, fixture } = await setUp(
            { ...compressing, placeholderImageUrl: PLACEHOLDER_URL },
            INITIAL_URL
          );

          component.filesChanged(selectedFiles());
          await fixture.whenStable();

          expect(control.value).toBeNull();
          const box = query(el, '.image-box');
          expect(query(box, '.processing-scrim')).toBeTruthy();
          expect(query(box, 'img').getAttribute('src')).toBe(INITIAL_URL);
          expect(box.querySelectorAll('img').length).toBe(1);
          // the box is the same one: no placeholder or dropzone replaced it
          expect(maybe(el, '.drop-container')).toBeNull();
        });

        it('falls back to the placeholder when processing fails', async () => {
          const { el, component, fixture } = await setUp(
            { ...compressing, placeholderImageUrl: PLACEHOLDER_URL },
            INITIAL_URL
          );
          compress.mockImplementation(() => Promise.reject(new Error('bad')));

          component.filesChanged(selectedFiles());
          await flush(fixture);

          expect(maybe(el, '.processing-scrim')).toBeNull();
          expect(query(el, '.image-box img').getAttribute('src')).toBe(
            PLACEHOLDER_URL
          );
        });

        it('falls back to the dropzone when processing fails and there is no placeholder', async () => {
          const { el, component, fixture } = await setUp(
            compressing,
            INITIAL_URL
          );
          compress.mockImplementation(() => Promise.reject(new Error('bad')));

          component.filesChanged(selectedFiles());
          await flush(fixture);

          expect(maybe(el, '.image-box img')).toBeNull();
          expect(maybe(el, '.drop-container')).toBeTruthy();
        });

        it('shows the new image once it is processed, with no placeholder in between', async () => {
          const { el, component, fixture } = await setUp(
            { ...compressing, placeholderImageUrl: PLACEHOLDER_URL },
            INITIAL_URL
          );
          const seen: (string | null)[] = [];
          const observer = new MutationObserver(() =>
            seen.push(
              el.querySelector('.image-box img')?.getAttribute('src') ?? null
            )
          );
          observer.observe(el, {
            subtree: true,
            childList: true,
            attributes: true,
          });
          compress.mockImplementation(async () => new File(['x'], 'photo.png'));

          component.filesChanged(selectedFiles());
          await flush(fixture);
          observer.disconnect();

          expect(query(el, '.image-box img').getAttribute('src')).toBe(
            'data:image/png;base64,AA'
          );
          expect(seen).not.toContain(PLACEHOLDER_URL);
          expect(seen).not.toContain(null);
        });

        it('does not bring the image back after it is cleared', async () => {
          const { el, component, fixture } = await setUp(
            { ...compressing, placeholderImageUrl: PLACEHOLDER_URL },
            INITIAL_URL
          );

          component.clearFileInput();
          await fixture.whenStable();

          expect(query(el, '.image-box img').getAttribute('src')).toBe(
            PLACEHOLDER_URL
          );
        });

        it('marks the field as processing, so the control error ("please wait") is hidden behind the scrim', async () => {
          const { el, component, fixture } = await setUp(compressing);

          expect(query(el, '.inline-field').classList).not.toContain(
            'inline-processing'
          );
          component.filesChanged(selectedFiles());
          await fixture.whenStable();

          expect(query(el, '.inline-field').classList).toContain(
            'inline-processing'
          );
        });

        it('removes the scrim, and shows the failure under the box as an error, when processing fails', async () => {
          const { el, component, fixture } = await setUp(compressing);
          compress.mockImplementation(() => Promise.reject(new Error('bad')));

          component.filesChanged(selectedFiles());
          await fixture.whenStable();
          await new Promise((resolve) => setTimeout(resolve, 0));
          await fixture.whenStable();

          expect(maybe(el, '.processing-scrim')).toBeNull();
          expect(query(el, 'p.tft-control-error').textContent).toContain(
            'photo.png'
          );
          // shown once, by the control error
          expect(el.textContent?.split('photo.png').length).toBe(2);
        });
      });
    });
  });

  describe('processing error order', () => {
    const compressionConfig: ImageUploadFieldConfig = {
      ...config,
      compressImage: true,
      // any file is bigger than these, so every selection is compressed
      targetCompressedImageFileSizeMb: 0,
      minCompressionThresholdMb: 0,
    };
    const compress = imageCompression as unknown as jest.Mock;
    const flush = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    };
    const keys = (errors: ValidationErrors | null) => Object.keys(errors ?? {});
    const files = () =>
      ({
        0: new File(['pixels'], 'photo.png', { type: 'image/png' }),
        length: 1,
      } as unknown as FileList);

    /** Compresses the way the component asks, but only finishes when the test says so. */
    let finish: (file: File) => void;
    let fail: (error: Error) => void;

    async function setUp(validators = [Validators.required]) {
      const control = new FormControl(null, validators);
      const uploadGroup = new FormGroup({ field: control });
      const uploadFixture = TestBed.createComponent(ImageUploadFieldComponent);
      uploadFixture.componentRef.setInput('config', {
        ...compressionConfig,
        validators,
      });
      uploadFixture.componentRef.setInput('group', uploadGroup);
      await uploadFixture.whenStable();
      fixture = uploadFixture;
      component = uploadFixture.componentInstance;
      return control;
    }

    const errorText = () =>
      (
        fixture.nativeElement.querySelector('p.tft-control-error')
          ?.textContent ?? ''
      ).trim();

    beforeEach(() => {
      compress.mockReset();
      compress.mockImplementation(
        () =>
          new Promise<File>((resolve, reject) => {
            finish = resolve;
            fail = reject;
          })
      );
    });

    it('lists the processing error before required while compressing', async () => {
      const control = await setUp();

      component.filesChanged(files());

      expect(keys(control.errors)).toEqual(['imageProcessing', 'required']);
      expect(getErrorMessage(control.errors)).toBe(
        'Please wait while the image is processed'
      );
    });

    it('lists the failure before required after a compression fails', async () => {
      const control = await setUp();
      component.filesChanged(files());

      fail(new Error('boom'));
      await flush();

      expect(keys(control.errors)).toEqual([
        'imageProcessingFailed',
        'required',
      ]);
      expect(getErrorMessage(control.errors)).toBe(
        'Unable to process "photo.png". Please try a different image.'
      );
    });

    it('shows the processing message, not the required message, while compressing', async () => {
      await setUp();

      component.filesChanged(files());
      await flush();

      expect(errorText()).toBe('Please wait while the image is processed');
    });

    it('shows the failure message, not the required message, after a failure', async () => {
      await setUp();
      component.filesChanged(files());

      fail(new Error('boom'));
      await flush();

      expect(errorText()).toBe(
        'Unable to process "photo.png". Please try a different image.'
      );
    });

    it('shows the failure message once, as the control error', async () => {
      await setUp();
      component.filesChanged(files());

      fail(new Error('boom'));
      await flush();

      const el = fixture.nativeElement as HTMLElement;
      expect(
        el.textContent?.split('Unable to process "photo.png"').length
      ).toBe(2);
      expect(errorText()).toBe(
        'Unable to process "photo.png". Please try a different image.'
      );
    });

    it('goes back to the required error when the field is cleared', async () => {
      const control = await setUp();
      component.filesChanged(files());
      expect(keys(control.errors)).toContain('imageProcessing');

      component.clearFileInput();

      expect(keys(control.errors)).toEqual(['required']);
    });

    it('has no error once a compression succeeds', async () => {
      const control = await setUp();
      component.filesChanged(files());

      finish(new File(['small'], 'photo.png', { type: 'image/png' }));
      await flush();

      expect(control.errors).toBeNull();
    });

    it('keeps the other validators of the config after the processing error', async () => {
      const custom = () => ({ custom: true });
      const control = await setUp([Validators.required, custom]);

      component.filesChanged(files());

      expect(keys(control.errors)).toEqual([
        'imageProcessing',
        'required',
        'custom',
      ]);
      expect(control.hasValidator(Validators.required)).toBe(true);
      expect(control.hasValidator(custom)).toBe(true);
    });

    it('still reports Validators.required on the control once the field is set up, so Material marks it required', async () => {
      const control = await setUp();

      expect(control.hasValidator(Validators.required)).toBe(true);
      component.filesChanged(files());
      expect(control.hasValidator(Validators.required)).toBe(true);
    });

    it('removes the processing validator when the field is destroyed, and required still applies', async () => {
      const control = await setUp();
      component.filesChanged(files());

      fixture.destroy();
      // a leftover processing state must no longer make the control invalid
      component.processingState.set('failed');
      control.updateValueAndValidity();

      expect(keys(control.errors)).toEqual(['required']);
      expect(control.hasValidator(Validators.required)).toBe(true);
    });
  });

  describe('compression timeout', () => {
    const compress = imageCompression as unknown as jest.Mock;
    const tookTooLong =
      'Compressing "photo.png" took too long. Please try again or choose a smaller image.';
    const files = (name = 'photo.png') =>
      ({
        0: new File(['pixels'], name, { type: 'image/png' }),
        length: 1,
      } as unknown as FileList);
    const flushMicrotasks = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };

    // the signal of the latest compression and the way to settle it: a compression only settles when the test says so
    let signal: AbortSignal;
    let finish: (file: File) => void;
    let fail: (error: Error) => void;
    let filesChanged: jest.Mock;
    let stateChange: jest.Mock;

    async function setUp(extra: Partial<ImageUploadFieldConfig> = {}) {
      filesChanged = jest.fn();
      stateChange = jest.fn();
      const control = new FormControl(null, [Validators.required]);
      const uploadFixture = TestBed.createComponent(ImageUploadFieldComponent);
      uploadFixture.componentRef.setInput('config', {
        ...config,
        compressImage: true,
        targetCompressedImageFileSizeMb: 0,
        minCompressionThresholdMb: 0,
        validators: [Validators.required],
        filesChanged,
        processingStateChange: stateChange,
        ...extra,
      });
      uploadFixture.componentRef.setInput(
        'group',
        new FormGroup({ field: control })
      );
      await uploadFixture.whenStable();
      fixture = uploadFixture;
      component = uploadFixture.componentInstance;
      // fake timers from here on, so the timeout is driven by the test
      jest.useFakeTimers();
      return control;
    }

    const failedChanges = () =>
      stateChange.mock.calls.filter(([state]) => state === 'failed');

    beforeEach(() => {
      compress.mockReset();
      compress.mockImplementation(
        (_file: File, options: { signal: AbortSignal }) => {
          signal = options.signal;
          return new Promise<File>((resolve, reject) => {
            finish = resolve;
            fail = reject;
          });
        }
      );
    });

    afterEach(() => jest.useRealTimers());

    it('fails after 30 seconds by default, with its own message, the failure error first and the compression aborted', async () => {
      const control = await setUp();
      component.filesChanged(files());

      jest.advanceTimersByTime(29999);
      expect(component.processingState()).toBe('processing');
      expect(signal.aborted).toBe(false);

      jest.advanceTimersByTime(1);
      expect(component.processingState()).toBe('failed');
      expect(component.failureMessage()).toBe(tookTooLong);
      expect(Object.keys(present(control.errors, 'errors'))).toEqual([
        'imageProcessingFailed',
        'required',
      ]);
      expect(getErrorMessage(control.errors)).toBe(tookTooLong);
      expect(signal.aborted).toBe(true);
      expect(failedChanges()).toHaveLength(1);
      expect(component.progress()).toBeUndefined();
    });

    it('uses compressionTimeoutMs from the config', async () => {
      await setUp({ compressionTimeoutMs: 100 });
      component.filesChanged(files());

      jest.advanceTimersByTime(99);
      expect(component.processingState()).toBe('processing');
      jest.advanceTimersByTime(1);

      expect(component.processingState()).toBe('failed');
      expect(component.failureMessage()).toBe(tookTooLong);
    });

    it('never times out when compressionTimeoutMs is 0', async () => {
      await setUp({ compressionTimeoutMs: 0 });
      component.filesChanged(files());

      jest.advanceTimersByTime(24 * 60 * 60 * 1000);

      expect(component.processingState()).toBe('processing');
      expect(signal.aborted).toBe(false);
      expect(jest.getTimerCount()).toBe(0);
    });

    it('does not fail a compression that finished before the timeout', async () => {
      const control = await setUp();
      component.filesChanged(files());

      finish(new File(['small'], 'photo.png', { type: 'image/png' }));
      await flushMicrotasks();
      // the timeout timer is cleared once the compression is done (a short advance first runs the timers Angular schedules itself)
      jest.advanceTimersByTime(1000);
      expect(jest.getTimerCount()).toBe(0);
      jest.advanceTimersByTime(60000);

      expect(component.processingState()).toBe('idle');
      expect(control.value).toBeInstanceOf(File);
      expect(filesChanged).toHaveBeenCalledTimes(1);
      expect(failedChanges()).toHaveLength(0);
    });

    it('ignores a late result of a compression that timed out', async () => {
      const control = await setUp();
      component.filesChanged(files());
      jest.advanceTimersByTime(30000);

      finish(new File(['small'], 'photo.png', { type: 'image/png' }));
      await flushMicrotasks();

      expect(component.processingState()).toBe('failed');
      expect(control.value).toBeNull();
      expect(filesChanged).not.toHaveBeenCalled();
      expect(stateChange.mock.calls.map(([state]) => state)).toEqual([
        'processing',
        'failed',
      ]);
    });

    it('ignores a late rejection of a compression that timed out', async () => {
      await setUp();
      component.filesChanged(files());
      jest.advanceTimersByTime(30000);

      fail(new Error('aborted'));
      await flushMicrotasks();

      expect(component.processingState()).toBe('failed');
      expect(component.failureMessage()).toBe(tookTooLong);
      expect(failedChanges()).toHaveLength(1);
    });

    it('processes a new selection normally after a timeout', async () => {
      const control = await setUp();
      component.filesChanged(files());
      jest.advanceTimersByTime(30000);
      expect(component.processingState()).toBe('failed');

      component.filesChanged(files('second.png'));
      expect(component.processingState()).toBe('processing');
      expect(Object.keys(present(control.errors, 'errors'))[0]).toBe(
        'imageProcessing'
      );
      finish(new File(['small'], 'second.png', { type: 'image/png' }));
      await flushMicrotasks();

      expect(component.processingState()).toBe('idle');
      expect(control.value).toBeInstanceOf(File);
      expect(filesChanged).toHaveBeenCalledTimes(1);
      expect(stateChange.mock.calls.map(([state]) => state)).toEqual([
        'processing',
        'failed',
        'processing',
        'idle',
      ]);
    });

    it('cancels the timer when the field is cleared', async () => {
      await setUp();
      component.filesChanged(files());
      jest.advanceTimersByTime(1000);
      expect(jest.getTimerCount()).toBe(1);

      component.clearFileInput();
      jest.advanceTimersByTime(1000);
      expect(jest.getTimerCount()).toBe(0);
      jest.advanceTimersByTime(60000);

      expect(component.processingState()).toBe('idle');
      expect(failedChanges()).toHaveLength(0);
    });

    it('cancels the timer when the field is destroyed', async () => {
      await setUp();
      component.filesChanged(files());
      jest.advanceTimersByTime(1000);
      expect(jest.getTimerCount()).toBe(1);

      fixture.destroy();
      jest.advanceTimersByTime(1000);
      expect(jest.getTimerCount()).toBe(0);
      jest.advanceTimersByTime(60000);

      expect(failedChanges()).toHaveLength(0);
    });

    it('shows the timeout message in the inline error', async () => {
      await setUp();
      component.filesChanged(files());
      jest.advanceTimersByTime(30000);
      // let the change detection Angular scheduled with the fake timers run, then go back to real timers
      jest.advanceTimersByTime(1000);

      jest.useRealTimers();
      await fixture.whenStable();

      expect(
        fixture.nativeElement
          .querySelector('p.tft-control-error')
          ?.textContent.trim()
      ).toBe(tookTooLong);
    });
  });
});

describe('ImageUploadFieldComponent baked fit', () => {
  const compress = imageCompression as unknown as jest.Mock;
  const render = renderImageFit as unknown as jest.Mock;
  const INITIAL_URL = 'https://example.com/avatar.png';
  const baseConfig: ImageUploadFieldConfig = {
    controlName: 'field',
    controlType: ControlType.IMAGE_UPLOAD,
    label: 'Avatar',
    acceptedTypes: 'image/*',
    aspectRatio: 1,
  };

  interface SetUp {
    el: HTMLElement;
    fixture: ComponentFixture<ImageUploadFieldComponent>;
    component: ImageUploadFieldComponent;
    control: FormControl;
    filesChanged: jest.Mock;
    stateChange: jest.Mock;
  }

  async function setUp(
    overrides: Partial<ImageUploadFieldConfig> = {},
    value?: string
  ): Promise<SetUp> {
    const filesChanged = jest.fn();
    const stateChange = jest.fn();
    const control = new FormControl(null);
    const fixture = TestBed.createComponent(ImageUploadFieldComponent);
    fixture.componentRef.setInput('config', {
      ...baseConfig,
      filesChanged,
      processingStateChange: stateChange,
      ...overrides,
    });
    fixture.componentRef.setInput('group', new FormGroup({ field: control }));
    if (value) fixture.componentRef.setInput('value', value);
    await fixture.whenStable();
    return {
      el: fixture.nativeElement as HTMLElement,
      fixture,
      component: fixture.componentInstance,
      control,
      filesChanged,
      stateChange,
    };
  }

  const flush = async (fixture: ComponentFixture<unknown>) => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
  };
  const flushMicrotasks = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  // jsdom's File has no text()
  const readText = (file: File) =>
    new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(file);
    });
  const selected = (name = 'photo.png', type = 'image/png') => {
    const file = new File(['pixels'], name, { type });
    return { file, list: { 0: file, length: 1 } as unknown as FileList };
  };
  /** a render that settles the way the test says */
  const renderedAs = (name?: string) =>
    render.mockImplementation(
      async (file: File) =>
        new File(['baked'], name ?? file.name, { type: file.type })
    );
  const maybe = (el: HTMLElement, selector: string) =>
    el.querySelector<HTMLElement>(selector);
  const toggle = (el: HTMLElement) =>
    el.querySelector<HTMLButtonElement>('.actions button[aria-pressed]');
  const imageEl = (el: HTMLElement) =>
    query<HTMLImageElement>(el, '.image-button img');
  const compressing = {
    compressImage: true,
    targetCompressedImageFileSizeMb: 0,
    minCompressionThresholdMb: 0,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageUploadFieldComponent],
    }).compileComponents();
    render.mockReset();
    compress.mockReset();
    renderedAs();
  });

  describe('when it applies', () => {
    it('does not render a file without an aspectRatio: it passes through as before', async () => {
      const { component, control, fixture, filesChanged } = await setUp({
        aspectRatio: undefined,
        allowFitChange: true,
      });
      const { file, list } = selected();

      component.filesChanged(list);
      await flush(fixture);

      expect(render).not.toHaveBeenCalled();
      expect(control.value).toBeInstanceOf(File);
      expect(control.value.name).toBe('photo.png');
      expect(filesChanged).toHaveBeenCalledWith(
        expect.anything(),
        control.value
      );
      expect(control.value).not.toBe(file);
    });

    it.each([0, -1, NaN, Infinity])(
      'does not render with an unusable aspectRatio of %s',
      async (aspectRatio) => {
        const { component, fixture } = await setUp({ aspectRatio });

        component.filesChanged(selected().list);
        await flush(fixture);

        expect(render).not.toHaveBeenCalled();
      }
    );

    it('renders the selected file with the ratio, the fit (cover by default), the fill colour (white by default) and an abort signal', async () => {
      const { component, fixture } = await setUp({ aspectRatio: 16 / 9 });
      const { file, list } = selected();

      component.filesChanged(list);
      await flush(fixture);

      expect(render).toHaveBeenCalledTimes(1);
      expect(render).toHaveBeenCalledWith(file, {
        ratio: 16 / 9,
        fit: 'cover',
        fillColor: '#ffffff',
        signal: expect.any(AbortSignal),
      });
    });

    it('passes the configured fit and fillColor on', async () => {
      const { component, fixture } = await setUp({
        fit: 'contain',
        fillColor: '#00ff00',
      });

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(render).toHaveBeenCalledWith(
        expect.any(File),
        expect.objectContaining({ fit: 'contain', fillColor: '#00ff00' })
      );
    });

    it('sets the rendered file as the value and passes it to filesChanged', async () => {
      const { component, control, fixture, filesChanged } = await setUp();
      const rendered = new File(['baked'], 'baked.png', { type: 'image/png' });
      render.mockResolvedValue(rendered);

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(control.value).toBeInstanceOf(File);
      expect(control.value.name).toBe('baked.png');
      expect(await readText(control.value)).toBe('baked');
      expect(filesChanged).toHaveBeenCalledTimes(1);
      expect(filesChanged).toHaveBeenCalledWith(
        expect.anything(),
        control.value
      );
    });

    it('lets fileName win over the name of the rendered file', async () => {
      const { component, control, fixture } = await setUp({
        fileName: 'avatar.png',
      });
      renderedAs('renamed.png');

      component.filesChanged(selected('photo.gif', 'image/gif').list);
      await flush(fixture);

      expect(control.value.name).toBe('avatar.png');
    });

    it('keeps the name the renderer gave a file whose type it changed', async () => {
      const { component, control, fixture } = await setUp();
      render.mockResolvedValue(
        new File(['baked'], 'photo.png', { type: 'image/png' })
      );

      component.filesChanged(selected('photo.gif', 'image/gif').list);
      await flush(fixture);

      expect(control.value.name).toBe('photo.png');
      expect(control.value.type).toBe('image/png');
    });
  });

  describe('the pipeline', () => {
    it('renders before it compresses, and compresses what was rendered', async () => {
      const { component, control, fixture, filesChanged } = await setUp(
        compressing
      );
      const rendered = new File(['baked'], 'baked.png', { type: 'image/png' });
      const compressed = new File(['small'], 'baked.png', {
        type: 'image/png',
      });
      render.mockResolvedValue(rendered);
      compress.mockResolvedValue(compressed);

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(render).toHaveBeenCalledTimes(1);
      expect(compress).toHaveBeenCalledTimes(1);
      expect(render.mock.invocationCallOrder[0]).toBeLessThan(
        compress.mock.invocationCallOrder[0]
      );
      expect(compress.mock.calls[0][0]).toBe(rendered);
      expect(await readText(control.value)).toBe('small');
      expect(filesChanged).toHaveBeenCalledTimes(1);
    });

    it('decides about compression from the size of the rendered file', async () => {
      const { component, fixture } = await setUp({
        compressImage: true,
        targetCompressedImageFileSizeMb: 0.0000001,
        minCompressionThresholdMb: 0.0000001,
      });
      // the selected file is big, the rendered one is below the thresholds
      render.mockResolvedValue(
        new File([''], 'baked.png', { type: 'image/png' })
      );

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(compress).not.toHaveBeenCalled();
    });

    it('is processing, and the control invalid, while it renders', async () => {
      const { component, control, fixture, stateChange } = await setUp();
      let finish: (file: File) => void = () => undefined;
      render.mockImplementation(
        () => new Promise<File>((resolve) => (finish = resolve))
      );

      component.filesChanged(selected().list);
      await fixture.whenStable();

      expect(component.processingState()).toBe('processing');
      expect(Object.keys(control.errors ?? {})).toEqual(['imageProcessing']);
      finish(new File(['baked'], 'photo.png', { type: 'image/png' }));
      await flush(fixture);

      expect(component.processingState()).toBe('idle');
      expect(control.errors).toBeNull();
      expect(stateChange.mock.calls.map(([state]) => state)).toEqual([
        'processing',
        'idle',
      ]);
    });

    it('fails with the "Unable to process" message when the render fails, and does not compress', async () => {
      const { component, control, fixture, stateChange, filesChanged } =
        await setUp(compressing);
      render.mockRejectedValue(new Error('no canvas'));

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(component.processingState()).toBe('failed');
      expect(component.failureMessage()).toBe(
        'Unable to process "photo.png". Please try a different image.'
      );
      expect(Object.keys(control.errors ?? {})).toEqual([
        'imageProcessingFailed',
      ]);
      expect(control.value).toBeNull();
      expect(compress).not.toHaveBeenCalled();
      expect(filesChanged).not.toHaveBeenCalled();
      expect(stateChange.mock.calls.map(([state]) => state)).toEqual([
        'processing',
        'failed',
      ]);
    });

    it('recovers from a failed render with a new selection', async () => {
      const { component, control, fixture } = await setUp();
      render.mockRejectedValueOnce(new Error('no canvas'));
      component.filesChanged(selected().list);
      await flush(fixture);
      expect(component.processingState()).toBe('failed');

      component.filesChanged(selected('second.png').list);
      await flush(fixture);

      expect(component.processingState()).toBe('idle');
      expect(control.value.name).toBe('second.png');
    });
  });

  describe('cancelling a render', () => {
    let signals: AbortSignal[];
    let finishes: ((file: File) => void)[];

    beforeEach(() => {
      signals = [];
      finishes = [];
      render.mockImplementation(
        (_file: File, options: { signal: AbortSignal }) => {
          signals.push(options.signal);
          return new Promise<File>((resolve) => finishes.push(resolve));
        }
      );
    });

    it('aborts it when another file is selected, and ignores its late result', async () => {
      const { component, control, fixture } = await setUp();
      component.filesChanged(selected('first.png').list);
      expect(signals[0].aborted).toBe(false);

      component.filesChanged(selected('second.png').list);
      expect(signals[0].aborted).toBe(true);
      expect(signals[1].aborted).toBe(false);
      finishes[0](new File(['first'], 'first.png', { type: 'image/png' }));
      finishes[1](new File(['second'], 'second.png', { type: 'image/png' }));
      await flush(fixture);

      expect(control.value.name).toBe('second.png');
    });

    it('aborts it when the field is cleared, and a late result changes nothing', async () => {
      const { component, control, fixture, filesChanged } = await setUp();
      component.filesChanged(selected().list);

      component.clearFileInput();
      expect(signals[0].aborted).toBe(true);
      finishes[0](new File(['baked'], 'photo.png', { type: 'image/png' }));
      await flush(fixture);

      expect(control.value).toBeNull();
      expect(component.processingState()).toBe('idle');
      expect(filesChanged).not.toHaveBeenCalled();
    });

    it('aborts it when the field is reset', async () => {
      const { component, control, fixture } = await setUp({}, INITIAL_URL);
      component.filesChanged(selected().list);

      component.resetToInitialValue(INITIAL_URL);
      expect(signals[0].aborted).toBe(true);
      finishes[0](new File(['baked'], 'photo.png', { type: 'image/png' }));
      await flush(fixture);

      expect(control.value).toBe(INITIAL_URL);
    });

    it('aborts it when the field is destroyed', async () => {
      const { component, fixture, filesChanged } = await setUp();
      component.filesChanged(selected().list);

      fixture.destroy();
      expect(signals[0].aborted).toBe(true);
      finishes[0](new File(['baked'], 'photo.png', { type: 'image/png' }));
      await flushMicrotasks();

      expect(filesChanged).not.toHaveBeenCalled();
    });

    describe('by the timeout', () => {
      afterEach(() => jest.useRealTimers());

      it('aborts it and fails with the "took too long" message after compressionTimeoutMs', async () => {
        const { component, control } = await setUp({
          compressionTimeoutMs: 100,
        });
        jest.useFakeTimers();
        component.filesChanged(selected().list);

        jest.advanceTimersByTime(99);
        expect(component.processingState()).toBe('processing');
        expect(signals[0].aborted).toBe(false);
        jest.advanceTimersByTime(1);

        expect(signals[0].aborted).toBe(true);
        expect(component.processingState()).toBe('failed');
        expect(component.failureMessage()).toContain('took too long');
        expect(Object.keys(control.errors ?? {})).toEqual([
          'imageProcessingFailed',
        ]);
        // a late result is ignored
        finishes[0](new File(['baked'], 'photo.png', { type: 'image/png' }));
        await flushMicrotasks();
        expect(control.value).toBeNull();
        expect(component.processingState()).toBe('failed');
      });
    });
  });

  describe('the fit toggle', () => {
    const allowed = { allowFitChange: true };

    async function selectedAndRendered(
      overrides: Partial<ImageUploadFieldConfig> = {}
    ) {
      const result = await setUp({ ...allowed, ...overrides });
      const { file, list } = selected();
      result.component.filesChanged(list);
      await flush(result.fixture);
      return { ...result, file };
    }

    it('is a pressable icon button in the actions of a file that was selected', async () => {
      const { el } = await selectedAndRendered();

      const button = present(toggle(el), 'the fit toggle');
      expect(button.type).toBe('button');
      expect(button.closest('.actions')).toBeTruthy();
      expect(button.getAttribute('aria-pressed')).toBe('false');
      expect(button.getAttribute('aria-label')).toBe('Show whole image Avatar');
      expect(query(button, 'mat-icon').textContent?.trim()).toBe('fit_screen');
    });

    it('takes its text, for the name and the tooltip, from fitToggleText', async () => {
      const { el, fixture } = await selectedAndRendered({
        fitToggleText: 'Fit',
      });

      expect(present(toggle(el), 'toggle').getAttribute('aria-label')).toBe(
        'Fit Avatar'
      );
      const tooltip = fixture.debugElement
        .queryAll(By.directive(MatTooltip))
        .map((debug) => debug.injector.get(MatTooltip))
        .find((each) => each.message === 'Fit');
      expect(tooltip).toBeTruthy();
    });

    it('is not there without allowFitChange', async () => {
      const { el } = await selectedAndRendered({ allowFitChange: false });

      expect(toggle(el)).toBeNull();
      expect(el.querySelector('.actions')).toBeTruthy();
    });

    it('is not there without an aspectRatio', async () => {
      const { el } = await selectedAndRendered({ aspectRatio: undefined });

      expect(toggle(el)).toBeNull();
    });

    it('is not there for an initial value, which can not be rendered again', async () => {
      const { el } = await setUp(allowed, INITIAL_URL);

      expect(imageEl(el).getAttribute('src')).toBe(INITIAL_URL);
      expect(toggle(el)).toBeNull();
    });

    it('is not there for a placeholder', async () => {
      const { el } = await setUp({
        ...allowed,
        placeholderImageUrl: 'https://example.com/placeholder.png',
      });

      expect(toggle(el)).toBeNull();
    });

    it('is not there while the control holds something other than the selected file, for example an initial value set again', async () => {
      const { el, control, fixture } = await selectedAndRendered();
      expect(toggle(el)).toBeTruthy();

      control.patchValue(INITIAL_URL);
      await fixture.whenStable();

      expect(toggle(el)).toBeNull();
    });

    it('is not there when the field is disabled, like all the actions', async () => {
      const { el } = await selectedAndRendered({
        disabledCallback: () => of(true),
      });

      expect(el.querySelector('.actions')).toBeNull();
    });

    it('is there after an initial value was replaced by a selected file', async () => {
      const { component, el, fixture } = await setUp(allowed, INITIAL_URL);
      expect(toggle(el)).toBeNull();

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(toggle(el)).toBeTruthy();
    });

    it('re-runs the pipeline from the original file with the other fit, and shows pressed with a crop icon', async () => {
      const { component, el, control, fixture, file, filesChanged } =
        await selectedAndRendered();
      expect(render).toHaveBeenCalledTimes(1);
      const first = control.value;

      present(toggle(el), 'toggle').click();
      await flush(fixture);

      expect(render).toHaveBeenCalledTimes(2);
      // the original file, not the control's value, with the other fit
      expect(render.mock.calls[1][0]).toBe(file);
      expect(render.mock.calls[1][1]).toEqual(
        expect.objectContaining({ fit: 'contain', ratio: 1 })
      );
      expect(control.value).toBeInstanceOf(File);
      expect(control.value).not.toBe(first);
      expect(filesChanged).toHaveBeenCalledTimes(2);
      const button = present(toggle(el), 'toggle');
      expect(button.getAttribute('aria-pressed')).toBe('true');
      expect(query(button, 'mat-icon').textContent?.trim()).toBe('crop');
      expect(button.getAttribute('aria-label')).toBe('Show whole image Avatar');
      expect(component.processingState()).toBe('idle');
    });

    it('goes back to the first fit when pressed again', async () => {
      const { el, fixture, file } = await selectedAndRendered({ fit: 'cover' });

      present(toggle(el), 'toggle').click();
      await flush(fixture);
      present(toggle(el), 'toggle').click();
      await flush(fixture);

      expect(render.mock.calls.map(([, options]) => options.fit)).toEqual([
        'cover',
        'contain',
        'cover',
      ]);
      expect(render.mock.calls[2][0]).toBe(file);
      expect(present(toggle(el), 'toggle').getAttribute('aria-pressed')).toBe(
        'false'
      );
    });

    it('starts pressed when the configured fit is contain', async () => {
      const { el, fixture, file } = await selectedAndRendered({
        fit: 'contain',
      });

      expect(present(toggle(el), 'toggle').getAttribute('aria-pressed')).toBe(
        'true'
      );
      present(toggle(el), 'toggle').click();
      await flush(fixture);
      expect(render.mock.calls[1][0]).toBe(file);
      expect(render.mock.calls[1][1].fit).toBe('cover');
    });

    it('compresses the re-rendered file too', async () => {
      compress.mockResolvedValue(
        new File(['small'], 'photo.png', { type: 'image/png' })
      );
      const { el, fixture } = await selectedAndRendered(compressing);
      expect(compress).toHaveBeenCalledTimes(1);

      present(toggle(el), 'toggle').click();
      await flush(fixture);

      expect(compress).toHaveBeenCalledTimes(2);
    });

    it('cancels the render that is still running when it is toggled again', async () => {
      const { component, fixture } = await selectedAndRendered();
      const signals: AbortSignal[] = [];
      render.mockImplementation(
        (_file: File, options: { signal: AbortSignal }) => {
          signals.push(options.signal);
          return new Promise<File>(() => undefined);
        }
      );

      component.toggleFit();
      component.toggleFit();

      expect(signals[0].aborted).toBe(true);
      expect(signals[1].aborted).toBe(false);
      await fixture.whenStable();
    });

    it('does nothing without an original file', async () => {
      const { component } = await setUp(allowed, INITIAL_URL);

      component.toggleFit();

      expect(render).not.toHaveBeenCalled();
      expect(component.processingState()).toBe('idle');
    });

    it('goes away when the field is cleared, and the original file is dropped', async () => {
      const { component, el, fixture } = await selectedAndRendered();

      component.clearFileInput();
      await flush(fixture);
      expect(toggle(el)).toBeNull();
      component.toggleFit();

      expect(render).toHaveBeenCalledTimes(1);
    });

    it('goes away when the field is reset to its initial value, and the original file is dropped', async () => {
      const { component, el, fixture } = await setUp(
        { ...allowed, showResetButton: true },
        INITIAL_URL
      );
      component.filesChanged(selected().list);
      await flush(fixture);
      expect(toggle(el)).toBeTruthy();

      component.resetToInitialValue(INITIAL_URL);
      await flush(fixture);

      expect(toggle(el)).toBeNull();
      component.toggleFit();
      expect(render).toHaveBeenCalledTimes(1);
    });

    it('starts from the configured fit again for the next selected file, clear and reset', async () => {
      const { component, el, fixture } = await selectedAndRendered();
      present(toggle(el), 'toggle').click();
      await flush(fixture);
      expect(present(toggle(el), 'toggle').getAttribute('aria-pressed')).toBe(
        'true'
      );

      component.filesChanged(selected('next.png').list);
      await flush(fixture);

      expect(render.mock.calls[2][1].fit).toBe('cover');
      expect(present(toggle(el), 'toggle').getAttribute('aria-pressed')).toBe(
        'false'
      );
    });

    it('keeps the toggle under the scrim of the inline variant while it renders, and gives the keyboard focus back to it', async () => {
      const { el, fixture } = await selectedAndRendered({ variant: 'inline' });
      const button = present(toggle(el), 'toggle');
      button.focus();
      expect(document.activeElement).toBe(button);
      let finish: (file: File) => void = () => undefined;
      render.mockImplementation(
        () => new Promise<File>((resolve) => (finish = resolve))
      );

      button.click();
      await fixture.whenStable();
      expect(query(el, '.processing-scrim')).toBeTruthy();
      finish(new File(['baked'], 'photo.png', { type: 'image/png' }));
      await flush(fixture);

      const after = present(toggle(el), 'toggle');
      expect(after.getAttribute('aria-pressed')).toBe('true');
      expect(document.activeElement).toBe(after);
    });

    it('gives the keyboard focus back to the toggle in the field variant too', async () => {
      const { el, fixture } = await selectedAndRendered();
      present(toggle(el), 'toggle').focus();

      present(toggle(el), 'toggle').click();
      await flush(fixture);

      expect(document.activeElement).toBe(present(toggle(el), 'toggle'));
    });

    it('does not take the focus when it was not what asked for a render', async () => {
      const { component, el, fixture } = await selectedAndRendered();
      const other = present(
        el.querySelector<HTMLButtonElement>(
          '.actions button:not([aria-pressed])'
        ),
        'edit button'
      );
      other.focus();

      component.filesChanged(selected('next.png').list);
      await flush(fixture);

      expect(document.activeElement).not.toBe(toggle(el));
    });
  });

  describe('maxWidthOrHeight', () => {
    it('is the size the render draws at, so compression has no huge canvas to resize', async () => {
      const { component, fixture } = await setUp({ maxWidthOrHeight: 1200 });

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(render).toHaveBeenCalledWith(
        expect.any(File),
        expect.objectContaining({ maxSide: 1200 })
      );
    });

    it('is not a limit of the render when it is not set', async () => {
      const { component, fixture } = await setUp();

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(render.mock.calls[0][1].maxSide).toBeUndefined();
    });
  });

  describe('processing in the field variant', () => {
    const pending = () =>
      render.mockImplementation(() => new Promise<File>(() => undefined));

    it('keeps the image, in the same box, under a progress scrim, instead of swapping the box for a progress bar', async () => {
      const { el, component, fixture } = await setUp({}, INITIAL_URL);
      const box = query(el, '.image-box');
      pending();

      component.filesChanged(selected().list);
      await fixture.whenStable();

      expect(query(el, '.image-box')).toBe(box);
      expect(query(box, '.processing-scrim mat-progress-spinner')).toBeTruthy();
      expect(query(box, '[data-testid="image-processing"]')).toBe(
        query(box, '.processing-scrim')
      );
      expect(query(box, 'img').getAttribute('src')).toBe(INITIAL_URL);
      expect(query(box, '.box-content').hasAttribute('inert')).toBe(true);
      expect(query(box, '.processing-scrim').textContent?.trim()).toBe(
        'Processing: photo.png'
      );
      expect(maybe(el, 'crispr-selected-file')).toBeNull();
      expect(maybe(el, 'mat-form-field')).toBeTruthy();
    });

    it('keeps the placeholder, or the dropzone, under the scrim', async () => {
      const placeholder = await setUp({
        placeholderImageUrl: 'https://example.com/placeholder.png',
      });
      const empty = await setUp();
      pending();

      placeholder.component.filesChanged(selected().list);
      empty.component.filesChanged(selected().list);
      await placeholder.fixture.whenStable();
      await empty.fixture.whenStable();

      expect(query(placeholder.el, 'img').getAttribute('src')).toBe(
        'https://example.com/placeholder.png'
      );
      expect(query(placeholder.el, '.processing-scrim')).toBeTruthy();
      expect(
        query(empty.el, '.drop-container').closest('[inert]')
      ).toBeTruthy();
      expect(query(empty.el, '.image-box .processing-scrim')).toBeTruthy();
    });

    it('removes the scrim and does not bring the old image back when processing fails', async () => {
      const { el, component, fixture } = await setUp({}, INITIAL_URL);
      render.mockRejectedValue(new Error('no canvas'));

      component.filesChanged(selected().list);
      await flush(fixture);

      expect(maybe(el, '.processing-scrim')).toBeNull();
      expect(maybe(el, '.image-box img')).toBeNull();
      expect(maybe(el, '.drop-container')).toBeTruthy();
      expect(query(el, 'p.tft-control-error').textContent).toContain(
        'Unable to process "photo.png"'
      );
    });

    it('goes from the old image to the new one with nothing else in between', async () => {
      const { el, component, fixture } = await setUp({}, INITIAL_URL);
      const seen: (string | null)[] = [];
      const observer = new MutationObserver(() =>
        seen.push(
          el.querySelector('.image-box img')?.getAttribute('src') ?? null
        )
      );
      observer.observe(el, {
        subtree: true,
        childList: true,
        attributes: true,
      });

      component.filesChanged(selected().list);
      await flush(fixture);
      observer.disconnect();

      expect(query(el, '.image-box img').getAttribute('src')).toBe(
        'data:image/png;base64,AA'
      );
      expect(seen.length).toBeGreaterThan(0);
      for (const src of seen) {
        expect([INITIAL_URL, 'data:image/png;base64,AA']).toContain(src);
      }
    });

    it('does not bring the image back after it is cleared', async () => {
      const { el, component, fixture } = await setUp({}, INITIAL_URL);
      pending();
      component.filesChanged(selected().list);
      await fixture.whenStable();

      component.clearFileInput();
      await fixture.whenStable();

      expect(maybe(el, '.processing-scrim')).toBeNull();
      expect(maybe(el, '.image-box img')).toBeNull();
    });
  });

  describe('the timeout message', () => {
    afterEach(() => jest.useRealTimers());

    async function timesOut(overrides: Partial<ImageUploadFieldConfig>) {
      const { component } = await setUp({
        compressionTimeoutMs: 100,
        ...overrides,
      });
      render.mockImplementation(() => new Promise<File>(() => undefined));
      jest.useFakeTimers();
      component.filesChanged(selected().list);
      jest.advanceTimersByTime(100);
      return component;
    }

    it('says Processing when nothing is compressed', async () => {
      const component = await timesOut({});

      expect(component.failureMessage()).toBe(
        'Processing "photo.png" took too long. Please try again or choose a smaller image.'
      );
    });

    it('says Compressing when compressImage is on', async () => {
      const component = await timesOut({ compressImage: true });

      expect(component.failureMessage()).toBe(
        'Compressing "photo.png" took too long. Please try again or choose a smaller image.'
      );
    });
  });

  describe('layout with an aspectRatio', () => {
    const FIELD_HEIGHT = '200px';

    it('makes the box of the field variant that ratio at imagePreviewHeight high, instead of hugging the image', async () => {
      const { el, component } = await setUp(
        { aspectRatio: 2, imagePreviewHeight: FIELD_HEIGHT },
        INITIAL_URL
      );

      const box = query(el, '.image-box');
      expect(box.classList).toContain('ratio-box');
      expect(box.classList).not.toContain('fitted');
      expect(box.classList).not.toContain('inline-box');
      expect(box.style.getPropertyValue('aspect-ratio')).toBe('2');
      // the box is as wide as the preview is high times the ratio (a browser keeps the calc, jsdom computes it)
      expect(component.ratioBoxWidth()).toBe('calc(200px * 2)');
      expect(box.style.width).toMatch(/^calc\(/);
      // the ratio holds when the box shrinks to the field's width, so the height is not fixed
      expect(box.style.height).toBe('');
      expect(imageEl(el).style.height).toBe('');
    });

    it('lets the image hug the box without an aspectRatio, as before', async () => {
      const { el } = await setUp({ aspectRatio: undefined }, INITIAL_URL);

      const box = query(el, '.image-box');
      expect(box.classList).toContain('fitted');
      expect(box.classList).not.toContain('ratio-box');
      expect(box.style.getPropertyValue('aspect-ratio')).toBe('');
      expect(imageEl(el).style.height).toBe('250px');
      expect(imageEl(el).style.getPropertyValue('object-fit')).toBe('');
    });

    it('shows an image with the fit as object-fit, so an initial URL looks like a baked file', async () => {
      const cover = await setUp({}, INITIAL_URL);
      const contain = await setUp({ fit: 'contain' }, INITIAL_URL);

      expect(imageEl(cover.el).style.getPropertyValue('object-fit')).toBe(
        'cover'
      );
      expect(imageEl(contain.el).style.getPropertyValue('object-fit')).toBe(
        'contain'
      );
    });

    it('does the same in the inline variant, and leaves it to the stylesheet without an aspectRatio', async () => {
      const contain = await setUp(
        { variant: 'inline', fit: 'contain' },
        INITIAL_URL
      );
      const without = await setUp(
        { variant: 'inline', aspectRatio: undefined },
        INITIAL_URL
      );

      expect(imageEl(contain.el).style.getPropertyValue('object-fit')).toBe(
        'contain'
      );
      expect(imageEl(without.el).style.getPropertyValue('object-fit')).toBe('');
    });

    it('follows the toggle: the displayed fit is the fit of the file', async () => {
      const { component, el, fixture } = await setUp({ allowFitChange: true });
      component.filesChanged(selected().list);
      await flush(fixture);
      expect(imageEl(el).style.getPropertyValue('object-fit')).toBe('cover');

      present(toggle(el), 'toggle').click();
      await flush(fixture);

      expect(imageEl(el).style.getPropertyValue('object-fit')).toBe('contain');
    });
  });
});
