<script setup lang="ts">
import {
  push,
  remove,
  ref as dbRef,
  serverTimestamp,
  update,
} from 'firebase/database'
import { ref } from 'vue'
import { useDatabase, useDatabaseList } from 'vuefire'

interface Todo {
  created: Date
  finished: boolean
  text: string
}

const db = useDatabase()
const todosRef = dbRef(db, 'todos')
// TODO:
// const finishedTodos = query(todosRef, where('finished', '==', true))
// const unfinishedTodos = query(todosRef, where('finished', '==', false))

const todos = useDatabaseList<Todo>(todosRef)

const newTodoText = ref('')

function addTodo() {
  if (newTodoText.value) {
    push(todosRef, {
      text: newTodoText.value,
      finished: false,
      created: serverTimestamp(),
    })
    newTodoText.value = ''
  }
}

function updateTodoText(id: string, event: Event) {
  if (event.target instanceof HTMLInputElement) {
    return update(dbRef(db, 'todos/' + id), { text: event.target.value })
  }
}

function removeTodo(id: string) {
  return remove(dbRef(db, 'todos/' + id))
}

function toggleTodos() {
  // TODO:
}
</script>

<template>
  <button @click="toggleTodos">Toggle todos</button> <br />
  <form @submit.prevent="addTodo">
    <input v-model.trim="newTodoText" placeholder="Add new todo" />
    <button>Add Todo</button>
  </form>
  <ul>
    <li v-for="todo in todos" :key="todo.id">
      <input
        :value="todo.text"
        @input="updateTodoText(todo.id, $event)"
      />
      <button @click="removeTodo(todo.id)">X</button>
    </li>
  </ul>
</template>
