import { Directive, HostListener, input, output } from '@angular/core';

@Directive({
  selector: '[crisprFileDropzone]',
  standalone: true,
})
export class FileDropzoneDirective {
  readonly fileDrop = output<FileList>();

  readonly crisprFileDropzone = input(true);

  @HostListener('drop', ['$event'])
  onDrop($event: DragEvent) {
    if (this.crisprFileDropzone()) {
      $event.preventDefault();
      // a drop from the user always carries a dataTransfer
      const files = $event.dataTransfer?.files;
      if (files) {
        this.fileDrop.emit(files);
      }
    }
  }

  // Prevents DOM from trying to open file in browser
  @HostListener('dragover', ['$event'])
  onDragOver($event: DragEvent) {
    if (this.crisprFileDropzone()) {
      $event.preventDefault();
    }
  }
}
