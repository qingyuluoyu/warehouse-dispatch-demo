import ArrowRight from '@ant-design/icons-svg/es/asn/ArrowRightOutlined.js'
import Car from '@ant-design/icons-svg/es/asn/CarOutlined.js'
import CheckCircle from '@ant-design/icons-svg/es/asn/CheckCircleOutlined.js'
import Check from '@ant-design/icons-svg/es/asn/CheckOutlined.js'
import DeploymentUnit from '@ant-design/icons-svg/es/asn/DeploymentUnitOutlined.js'
import Environment from '@ant-design/icons-svg/es/asn/EnvironmentOutlined.js'
import Home from '@ant-design/icons-svg/es/asn/HomeOutlined.js'
import Inbox from '@ant-design/icons-svg/es/asn/InboxOutlined.js'
import Loading from '@ant-design/icons-svg/es/asn/LoadingOutlined.js'
import Profile from '@ant-design/icons-svg/es/asn/ProfileOutlined.js'
import Reload from '@ant-design/icons-svg/es/asn/ReloadOutlined.js'
import Right from '@ant-design/icons-svg/es/asn/RightOutlined.js'
import Schedule from '@ant-design/icons-svg/es/asn/ScheduleOutlined.js'
import Search from '@ant-design/icons-svg/es/asn/SearchOutlined.js'
import Shop from '@ant-design/icons-svg/es/asn/ShopOutlined.js'
import Swap from '@ant-design/icons-svg/es/asn/SwapOutlined.js'
import User from '@ant-design/icons-svg/es/asn/UserOutlined.js'

const icons = {
  'arrow-right': ArrowRight,
  'car': Car,
  'check-circle': CheckCircle,
  'check': Check,
  'deployment-unit': DeploymentUnit,
  'environment': Environment,
  'home': Home,
  'inbox': Inbox,
  'loading': Loading,
  'profile': Profile,
  'reload': Reload,
  'right': Right,
  'schedule': Schedule,
  'search': Search,
  'shop': Shop,
  'swap': Swap,
  'user': User
}

function draw(h, node) {
  return h(node.tag, { attrs: node.attrs }, (node.children || []).map(child => draw(h, child)))
}

export default {
  name: 'DemoIcon',
  functional: true,
  props: { type: String },
  render(h, context) {
    const name = context.props.type
    const icon = icons[name]
    return h('i', {
      class: ['anticon', context.data.staticClass, context.data.class, { 'icon-loading': name === 'loading' }],
      attrs: { 'aria-hidden': 'true' }
    }, icon ? [draw(h, icon.icon)] : [])
  }
}
