import '@testing-library/jest-dom';

if (typeof HTMLDialogElement !== 'undefined') {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close(returnValue?: string) {
      this.removeAttribute('open');
      if (returnValue !== undefined) {
        this.returnValue = returnValue;
      }
      this.dispatchEvent(new Event('close'));
    };
  }
}

if (typeof HTMLElement !== 'undefined') {
  if (!HTMLElement.prototype.showPopover) {
    HTMLElement.prototype.showPopover = function showPopover() {
      this.setAttribute('data-popover-open', 'true');
      const evt = new Event('toggle', { bubbles: false });
      Object.assign(evt, { newState: 'open', oldState: 'closed' });
      this.dispatchEvent(evt);
    };
  }
  if (!HTMLElement.prototype.hidePopover) {
    HTMLElement.prototype.hidePopover = function hidePopover() {
      this.removeAttribute('data-popover-open');
      const evt = new Event('toggle', { bubbles: false });
      Object.assign(evt, { newState: 'closed', oldState: 'open' });
      this.dispatchEvent(evt);
    };
  }
  if (!HTMLElement.prototype.togglePopover) {
    HTMLElement.prototype.togglePopover = function togglePopover(force?: boolean) {
      const isOpen = this.getAttribute('data-popover-open') === 'true';
      const next = force !== undefined ? force : !isOpen;
      if (next) {
        this.showPopover();
      } else {
        this.hidePopover();
      }
      return next;
    };
  }
}
