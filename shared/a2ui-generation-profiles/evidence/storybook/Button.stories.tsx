import type { ComponentProps, ReactElement } from 'react';
import { Button } from './components';

type Story = {
  args: ComponentProps<typeof Button>;
  render: (args: ComponentProps<typeof Button>) => ReactElement;
};

export default {
  title: 'Constraints/Button',
  component: Button,
  tags: ['autodocs'],
  parameters: {
    a2ui: { name: 'Button', primitiveId: 'action.button', category: 'primitive', status: 'supported', order: 10 },
    a11y: { keyboard: 'Enter and Space activate the button.' },
  },
};

export const Primary: Story = {
  args: { label: 'Save changes', variant: 'primary' },
  render: (args) => <Button {...args} />,
};

export const Secondary: Story = {
  args: { label: 'Cancel', variant: 'secondary' },
  render: (args) => <Button {...args} />,
};
