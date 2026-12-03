import { text } from '@storybook/addon-knobs';
import { InfoComponent } from './info.component';

export default {
  title: 'InfoComponent'
}

export const Primary = () => ({
  moduleMetadata: {
    imports: []
  },
  component: InfoComponent,
  props: {
    info: text('info', ),
  }
})