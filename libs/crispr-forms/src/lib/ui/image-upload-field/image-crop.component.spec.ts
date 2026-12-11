import { ComponentFixture, TestBed } from '@angular/core/testing';
import { present, query } from '../../../test-helpers';
import { ImageCrop } from './compute-crop-geometry';
import { ImageCropComponent } from './image-crop.component';

describe('ImageCropComponent', () => {
  let fixture: ComponentFixture<ImageCropComponent>;
  let el: HTMLElement;
  let applied: ImageCrop[];
  let cancelled: number;

  /** A frame of 200 x 200 client pixels at the origin: jsdom has no layout */
  const FRAME = {
    left: 0,
    top: 0,
    right: 200,
    bottom: 200,
    width: 200,
    height: 200,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  };

  const area = () => query(el, '.crop-area');
  const image = () => query<HTMLImageElement>(el, '.crop-image');
  const buttons = () => Array.from(el.querySelectorAll('button'));
  const button = (text: string) =>
    present(
      buttons().find((each) => each.textContent?.trim() === text),
      `the ${text} button`
    );

  async function setUp(
    inputs: Partial<{
      src: string;
      ratio: number;
      initialCrop: ImageCrop | null;
      label: string;
    }> = {},
    size: { width: number; height: number } | null = { width: 400, height: 400 }
  ) {
    fixture = TestBed.createComponent(ImageCropComponent);
    fixture.componentRef.setInput('src', inputs.src ?? 'blob:original');
    fixture.componentRef.setInput('ratio', inputs.ratio ?? 1);
    fixture.componentRef.setInput('label', inputs.label ?? 'Avatar');
    if (inputs.initialCrop !== undefined) {
      fixture.componentRef.setInput('initialCrop', inputs.initialCrop);
    }
    applied = [];
    cancelled = 0;
    fixture.componentInstance.applied.subscribe((crop) => applied.push(crop));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    jest.spyOn(area(), 'getBoundingClientRect').mockReturnValue(FRAME);
    if (size) await load(size.width, size.height);
  }

  /** The image has loaded at its natural size */
  async function load(width: number, height: number) {
    const img = image();
    Object.defineProperty(img, 'naturalWidth', {
      value: width,
      configurable: true,
    });
    Object.defineProperty(img, 'naturalHeight', {
      value: height,
      configurable: true,
    });
    img.dispatchEvent(new Event('load'));
    await fixture.whenStable();
  }

  async function key(
    key: string,
    init: KeyboardEventInit = {},
    target: HTMLElement = area()
  ) {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    await fixture.whenStable();
    return event;
  }

  /** A pointer event: jsdom's MouseEvent plus the pointer's id and type, which the component reads */
  async function pointerEvent(
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    init: {
      id: number;
      x: number;
      y: number;
      pointerType?: string;
      button?: number;
    }
  ) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: init.x,
      clientY: init.y,
      button: init.button ?? 0,
    });
    Object.defineProperty(event, 'pointerId', { value: init.id });
    Object.defineProperty(event, 'pointerType', {
      value: init.pointerType ?? 'mouse',
    });
    area().dispatchEvent(event);
    await fixture.whenStable();
  }

  /** The crop is `expected`, but for floating point noise */
  const expectNear = (crop: ImageCrop | undefined, expected: ImageCrop) => {
    expect(crop?.centerX).toBeCloseTo(expected.centerX, 10);
    expect(crop?.centerY).toBeCloseTo(expected.centerY, 10);
    expect(crop?.zoom).toBeCloseTo(expected.zoom, 10);
  };

  const applyNow = async () => {
    button('Apply').click();
    await fixture.whenStable();
    return applied.at(-1);
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageCropComponent],
    }).compileComponents();
  });

  describe('the frame', () => {
    it('is a focusable group named after the field, described by the keys', async () => {
      await setUp({ label: 'Avatar' });

      const frame = area();
      expect(frame.getAttribute('role')).toBe('group');
      expect(frame.getAttribute('tabindex')).toBe('0');
      expect(frame.getAttribute('aria-label')).toBe('Crop Avatar');
      const description = present(
        el.querySelector(`#${frame.getAttribute('aria-describedby')}`),
        'the description'
      );
      expect(description.textContent).toContain('arrow keys');
      expect(description.textContent).toContain('Shift');
      expect(description.textContent).toContain('Plus and minus');
      expect(description.textContent).toContain('Page Up and Page Down');
      expect(description.textContent).toContain('Enter applies');
      expect(description.textContent).toContain('Escape cancels');
    });

    it('describes the keys with the text it is given', async () => {
      await setUp();
      fixture.componentRef.setInput('keysDescription', 'Pfeiltasten: bewegen');
      await fixture.whenStable();

      const description = present(
        el.querySelector(`#${area().getAttribute('aria-describedby')}`),
        'the description'
      );
      expect(description.textContent?.trim()).toBe('Pfeiltasten: bewegen');
    });

    it('has the ratio of the output and shows the original image', async () => {
      await setUp({ ratio: 16 / 9, src: 'blob:original' });

      expect(area().style.aspectRatio).toBe(String(16 / 9));
      expect(image().getAttribute('src')).toBe('blob:original');
      expect(image().alt).toBe('');
    });

    it('takes the focus when it is shown', async () => {
      await setUp();

      expect(document.activeElement).toBe(area());
    });

    it('places the image as the crop says, in percentages of the frame', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 1 } });
      // zoom 1 of a square: the image is the frame
      expect(image().style.width).toBe('100%');
      expect(image().style.left).toBe('0%');
      expect(image().style.top).toBe('0%');

      await key('PageUp');
      // zoom 2 around the middle: the image is twice the frame, the middle of it in the frame's
      expect(image().style.width).toBe('200%');
      expect(image().style.left).toBe('-50%');
      expect(image().style.top).toBe('-50%');
    });

    it('places a wide image so that the frame shows its middle', async () => {
      await setUp({}, { width: 800, height: 400 });

      // the cover rectangle is 400 x 400 of 800 x 400
      expect(image().style.width).toBe('200%');
      expect(image().style.left).toBe('-50%');
      expect(image().style.top).toBe('0%');
    });
  });

  describe('before the image has loaded', () => {
    it('hides the image, disables Apply and the slider, and ignores keys', async () => {
      await setUp({}, null);

      expect(image().style.visibility).toBe('hidden');
      expect(button('Apply').disabled).toBe(true);
      expect(
        query<HTMLInputElement>(el, 'input[matSliderThumb]').disabled
      ).toBe(true);
      await key('+');
      await key('Enter');
      expect(applied).toEqual([]);
    });

    it('is ready once it has loaded', async () => {
      await setUp();

      expect(image().style.visibility).toBe('');
      expect(button('Apply').disabled).toBe(false);
    });

    it('stays unready when the image has no size', async () => {
      await setUp({}, { width: 0, height: 0 });

      expect(button('Apply').disabled).toBe(true);
    });
  });

  describe('Apply and Cancel', () => {
    it('are buttons that do not submit, with their texts', async () => {
      await setUp();

      expect(button('Apply').type).toBe('button');
      expect(button('Cancel').type).toBe('button');
    });

    it('take their texts from the inputs', async () => {
      fixture = TestBed.createComponent(ImageCropComponent);
      fixture.componentRef.setInput('src', 'blob:original');
      fixture.componentRef.setInput('ratio', 1);
      fixture.componentRef.setInput('applyText', 'Use');
      fixture.componentRef.setInput('cancelText', 'Back');
      fixture.componentRef.setInput('zoomLabel', 'Magnify');
      el = fixture.nativeElement;
      await fixture.whenStable();

      expect(buttons().map((each) => each.textContent?.trim())).toEqual([
        'Back',
        'Use',
      ]);
      expect(el.querySelector('.crop-zoom-label')?.textContent).toContain(
        'Magnify'
      );
    });

    it('Apply emits the crop, Cancel emits nothing else', async () => {
      await setUp({ initialCrop: { centerX: 0.25, centerY: 0.25, zoom: 2 } });

      button('Cancel').click();
      expect(cancelled).toBe(1);
      expect(applied).toEqual([]);

      expect(await applyNow()).toEqual({
        centerX: 0.25,
        centerY: 0.25,
        zoom: 2,
      });
      expect(applied.length).toBe(1);
    });

    it('start from the cover crop without an initial crop', async () => {
      await setUp();

      expect(await applyNow()).toEqual({ centerX: 0.5, centerY: 0.5, zoom: 1 });
    });

    it('Apply emits the crop clamped to the image', async () => {
      await setUp({ initialCrop: { centerX: 0, centerY: 5, zoom: 100 } });

      // 400 x 400 zooms to 6.25, a 64 px rectangle: its center is 32 px from the edges
      expectNear(await applyNow(), {
        centerX: 0.08,
        centerY: 0.92,
        zoom: 6.25,
      });
    });
  });

  describe('the keyboard', () => {
    it('zooms in and out with + and -, around the middle', async () => {
      await setUp({ initialCrop: { centerX: 0.4, centerY: 0.6, zoom: 2 } });

      await key('+');
      expectNear(await applyNow(), { centerX: 0.4, centerY: 0.6, zoom: 2.25 });

      await key('-');
      await key('-');
      expectNear(await applyNow(), { centerX: 0.4, centerY: 0.6, zoom: 1.75 });
    });

    it('also zooms with = and _, the keys of + and - without and with Shift', async () => {
      await setUp();

      await key('=', { code: 'Equal' });
      expect((await applyNow())?.zoom).toBe(1.25);
      await key('_', { code: 'Minus', shiftKey: true });
      expect((await applyNow())?.zoom).toBe(1);
    });

    describe('with the keys a real keyboard sends', () => {
      // + is Shift and = on a US keyboard, and Shift does not make a bigger step of it
      const plus = { key: '+', code: 'Equal', shiftKey: true };
      const minus = { key: '-', code: 'Minus' };
      const numpadPlus = { key: '+', code: 'NumpadAdd' };
      const numpadMinus = { key: '-', code: 'NumpadSubtract' };

      it('zooms in a quarter with +, with its Shift', async () => {
        await setUp();

        await key(plus.key, plus);

        expect((await applyNow())?.zoom).toBe(1.25);
      });

      it('zooms in and out by the same step: a + then a - is back where it started', async () => {
        await setUp({ initialCrop: { centerX: 0.4, centerY: 0.6, zoom: 2 } });

        await key(plus.key, plus);
        await key(minus.key, minus);

        expectNear(await applyNow(), { centerX: 0.4, centerY: 0.6, zoom: 2 });
      });

      it('does so with the numpad keys', async () => {
        await setUp({ initialCrop: { centerX: 0.4, centerY: 0.6, zoom: 2 } });

        await key(numpadPlus.key, numpadPlus);
        expect((await applyNow())?.zoom).toBe(2.25);
        await key(numpadMinus.key, numpadMinus);
        expect((await applyNow())?.zoom).toBe(2);
      });

      it('zooms out a quarter with _, the - with its Shift', async () => {
        await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

        await key('_', { code: 'Minus', shiftKey: true });

        expect((await applyNow())?.zoom).toBe(1.75);
      });
    });

    it('zooms in and out in larger steps with Page Up and Page Down', async () => {
      await setUp();

      await key('PageUp');
      expect((await applyNow())?.zoom).toBe(2);
      await key('PageDown');
      expect((await applyNow())?.zoom).toBe(1);
    });

    it('does not zoom out beyond 1, or in beyond the maximum', async () => {
      await setUp();
      await key('-');
      expect((await applyNow())?.zoom).toBe(1);

      for (let i = 0; i < 10; i++) await key('PageUp');
      // 400 x 400: a 64 px rectangle
      expect((await applyNow())?.zoom).toBe(6.25);
    });

    it('pans with the arrow keys, by a twentieth of what is visible', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      // what is visible is 200 of 400 px: 10 px, 0.025
      await key('ArrowLeft');
      expect((await applyNow())?.centerX).toBeCloseTo(0.475, 10);
      await key('ArrowRight');
      await key('ArrowRight');
      expect((await applyNow())?.centerX).toBeCloseTo(0.525, 10);
      await key('ArrowUp');
      expect((await applyNow())?.centerY).toBeCloseTo(0.475, 10);
      await key('ArrowDown');
      await key('ArrowDown');
      expect((await applyNow())?.centerY).toBeCloseTo(0.525, 10);
    });

    it('pans in larger steps with Shift', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await key('ArrowLeft', { shiftKey: true });
      await key('ArrowUp', { shiftKey: true });

      // a quarter of the 200 px that are visible is 50 px, 0.125
      const crop = await applyNow();
      expect(crop?.centerX).toBeCloseTo(0.375, 10);
      expect(crop?.centerY).toBeCloseTo(0.375, 10);
    });

    it('does not pan past the edge of the image', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      for (let i = 0; i < 5; i++) await key('ArrowLeft', { shiftKey: true });
      for (let i = 0; i < 5; i++) await key('ArrowDown', { shiftKey: true });

      expect(await applyNow()).toEqual({
        centerX: 0.25,
        centerY: 0.75,
        zoom: 2,
      });
    });

    it('does not pan an image that is all in the frame', async () => {
      await setUp();

      await key('ArrowLeft', { shiftKey: true });
      await key('ArrowUp', { shiftKey: true });

      expect(await applyNow()).toEqual({ centerX: 0.5, centerY: 0.5, zoom: 1 });
    });

    it('applies with Enter, and cancels with Escape', async () => {
      await setUp({ initialCrop: { centerX: 0.3, centerY: 0.7, zoom: 2 } });

      const enter = await key('Enter');
      expect(applied).toEqual([{ centerX: 0.3, centerY: 0.7, zoom: 2 }]);
      expect(enter.defaultPrevented).toBe(true);

      await key('Escape');
      expect(cancelled).toBe(1);
    });

    it('cancels with Escape from anywhere in the component, and keeps it from a dialog around it', async () => {
      await setUp();
      const outer = jest.fn();
      document.body.addEventListener('keydown', outer);

      await key('Escape', {}, button('Apply'));
      await key('Escape', {}, query<HTMLElement>(el, 'input[matSliderThumb]'));

      expect(cancelled).toBe(2);
      expect(outer).not.toHaveBeenCalled();
      document.body.removeEventListener('keydown', outer);
    });

    it('leaves the keys it does not use, and the combinations with Ctrl, Alt and Meta, to the browser', async () => {
      await setUp();

      const tab = await key('Tab');
      const copy = await key('+', { ctrlKey: true });
      const alt = await key('ArrowLeft', { altKey: true });

      expect(tab.defaultPrevented).toBe(false);
      expect(copy.defaultPrevented).toBe(false);
      expect(alt.defaultPrevented).toBe(false);
      expect((await applyNow())?.zoom).toBe(1);
    });

    it('stops the page scrolling under the keys it uses', async () => {
      await setUp();

      expect((await key('ArrowDown')).defaultPrevented).toBe(true);
      expect((await key('+')).defaultPrevented).toBe(true);
    });
  });

  describe('the zoom slider', () => {
    const thumb = () => query<HTMLInputElement>(el, 'input[matSliderThumb]');

    it('is named by its label, from 1 to the most this image zooms', async () => {
      await setUp();

      const label = query(el, '.crop-zoom-label');
      expect(label.textContent).toContain('Zoom');
      expect(thumb().getAttribute('aria-labelledby')).toBe(label.id);
      expect(thumb().min).toBe('1');
      expect(thumb().max).toBe('6.25');
    });

    it('zooms the crop, around the middle', async () => {
      await setUp({ initialCrop: { centerX: 0.4, centerY: 0.6, zoom: 1.5 } });

      thumb().value = '3';
      thumb().dispatchEvent(new Event('change'));
      await fixture.whenStable();

      expectNear(await applyNow(), { centerX: 0.4, centerY: 0.6, zoom: 3 });
    });

    it('follows the zoom the keys set', async () => {
      await setUp();

      await key('PageUp');

      expect(Number(thumb().value)).toBe(2);
    });
  });

  describe('dragging', () => {
    it('pans: the image follows the pointer', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointerdown', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointermove', { id: 1, x: 150, y: 80 });
      await pointerEvent('pointerup', { id: 1, x: 150, y: 80 });

      // 200 px of the image are in the 200 px frame: the image moved 50 px right and 20 px up
      const crop = await applyNow();
      expect(crop?.centerX).toBeCloseTo(0.375, 10);
      expect(crop?.centerY).toBeCloseTo(0.55, 10);
      expect(crop?.zoom).toBe(2);
    });

    it('goes by what was dragged since the start, and stops at the edge of the image', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointerdown', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointermove', { id: 1, x: 400, y: 100 });
      expect((await applyNow())?.centerX).toBe(0.25);
      // back to 50 px from where it started: not 250 px
      await pointerEvent('pointermove', { id: 1, x: 150, y: 100 });
      expect((await applyNow())?.centerX).toBeCloseTo(0.375, 10);
    });

    it('does nothing once the pointer is up, or for a pointer that is not down', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointermove', { id: 1, x: 150, y: 100 });
      await pointerEvent('pointerdown', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointerup', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointermove', { id: 1, x: 150, y: 100 });

      expect((await applyNow())?.centerX).toBe(0.5);
    });

    it('stops with pointercancel', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointerdown', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointercancel', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointermove', { id: 1, x: 150, y: 100 });

      expect((await applyNow())?.centerX).toBe(0.5);
    });

    it('works for a finger and a pen as it does for a mouse', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      for (const pointerType of ['touch', 'pen']) {
        await pointerEvent('pointerdown', {
          id: 1,
          x: 100,
          y: 100,
          pointerType,
        });
        await pointerEvent('pointermove', {
          id: 1,
          x: 120,
          y: 100,
          pointerType,
        });
        await pointerEvent('pointerup', { id: 1, x: 120, y: 100, pointerType });
      }

      expect((await applyNow())?.centerX).toBeCloseTo(0.4, 10);
    });

    it('ignores the buttons of the mouse other than the main one', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointerdown', { id: 1, x: 100, y: 100, button: 2 });
      await pointerEvent('pointermove', { id: 1, x: 150, y: 100 });

      expect((await applyNow())?.centerX).toBe(0.5);
    });

    it('ignores a drag before the image has loaded', async () => {
      await setUp({}, null);

      await pointerEvent('pointerdown', { id: 1, x: 100, y: 100 });
      await pointerEvent('pointermove', { id: 1, x: 150, y: 100 });
      await load(400, 400);

      expect((await applyNow())?.centerX).toBe(0.5);
    });
  });

  describe('pinching', () => {
    it('zooms by how far the two pointers move apart, around the point between them', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointerdown', {
        id: 1,
        x: 75,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointerdown', {
        id: 2,
        x: 125,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointermove', {
        id: 2,
        x: 175,
        y: 100,
        pointerType: 'touch',
      });

      // 50 px apart, now 100 px: twice the zoom. The midpoint moved 25 px right with it, which pans too.
      const crop = await applyNow();
      expect(crop?.zoom).toBe(4);
    });

    it('keeps the middle point of the pointers where it is when they spread evenly', async () => {
      await setUp({ initialCrop: { centerX: 0.4, centerY: 0.6, zoom: 2 } });

      await pointerEvent('pointerdown', {
        id: 1,
        x: 75,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointerdown', {
        id: 2,
        x: 125,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointermove', {
        id: 1,
        x: 50,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointermove', {
        id: 2,
        x: 150,
        y: 100,
        pointerType: 'touch',
      });

      // the midpoint is the middle of the frame, so the crop's center holds
      expectNear(await applyNow(), { centerX: 0.4, centerY: 0.6, zoom: 4 });
    });

    it('goes on as a pan when one finger is lifted, without a jump', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      await pointerEvent('pointerdown', {
        id: 1,
        x: 75,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointerdown', {
        id: 2,
        x: 125,
        y: 100,
        pointerType: 'touch',
      });
      await pointerEvent('pointerup', {
        id: 2,
        x: 125,
        y: 100,
        pointerType: 'touch',
      });
      const before = await applyNow();
      await pointerEvent('pointermove', {
        id: 1,
        x: 75,
        y: 100,
        pointerType: 'touch',
      });
      expect((await applyNow())?.centerX).toBeCloseTo(
        before?.centerX ?? NaN,
        10
      );

      await pointerEvent('pointermove', {
        id: 1,
        x: 95,
        y: 100,
        pointerType: 'touch',
      });
      expect((await applyNow())?.centerX).toBeCloseTo(0.45, 10);
    });
  });

  describe('the wheel', () => {
    async function wheel(init: WheelEventInit) {
      const event = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      area().dispatchEvent(event);
      await fixture.whenStable();
      return event;
    }

    it('zooms in when it scrolls up and out when it scrolls down, and keeps the page from scrolling', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      const up = await wheel({ deltaY: -100, clientX: 100, clientY: 100 });
      expect(up.defaultPrevented).toBe(true);
      expect((await applyNow())?.zoom).toBeCloseTo(2 * Math.exp(0.2), 10);

      await wheel({ deltaY: 100, clientX: 100, clientY: 100 });
      expect((await applyNow())?.zoom).toBeCloseTo(2, 10);
    });

    it('zooms around the pointer: the point under it stays there', async () => {
      await setUp({ initialCrop: { centerX: 0.5, centerY: 0.5, zoom: 2 } });

      // the frame's top left corner is the image's (100, 100): it stays the corner
      await wheel({ deltaY: -Math.log(2) / 0.002, clientX: 0, clientY: 0 });

      const crop = await applyNow();
      expect(crop?.zoom).toBeCloseTo(4, 10);
      // the rectangle is 100 px wide from x = 100: centered at 150 px
      expect(crop?.centerX).toBeCloseTo(150 / 400, 10);
      expect(crop?.centerY).toBeCloseTo(150 / 400, 10);
    });

    it('takes a wheel that scrolls in lines as 16 px a line', async () => {
      await setUp();

      await wheel({ deltaY: -2, deltaMode: 1, clientX: 100, clientY: 100 });

      expect((await applyNow())?.zoom).toBeCloseTo(Math.exp(32 * 0.002), 10);
    });

    it('does nothing before the image has loaded, and leaves the scroll to the page', async () => {
      await setUp({}, null);

      const event = await wheel({ deltaY: -100 });

      expect(event.defaultPrevented).toBe(false);
    });
  });
});
