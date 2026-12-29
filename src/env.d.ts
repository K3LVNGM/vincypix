/// <reference types="astro/client" />
declare namespace App {
  interface Locals {
    content: import('./data/content').Content;
  }
}
