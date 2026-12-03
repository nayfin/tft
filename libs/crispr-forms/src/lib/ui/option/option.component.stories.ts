import { text } from '@storybook/addon-knobs';
import { OptionComponent } from './option.component';

export default {
  title: 'OptionComponent'
}

export const Primary = () => ({
  moduleMetadata: {
    imports: []
  },
  component: OptionComponent,
  props: {
    option: text('option', ),
  }
})